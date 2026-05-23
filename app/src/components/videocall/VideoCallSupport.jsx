import { useCallback, useEffect, useRef, useState } from 'react';
import {
    Alert,
    Box,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Stack,
    Typography,
} from '@mui/material';
import VideocamIcon from '@mui/icons-material/Videocam';
import CallEndIcon from '@mui/icons-material/CallEnd';
import { useAuth } from '../../context/AuthContext';
import { createVideoSignalSocket } from '../../services/videoCall/videoSignalClient';
import { roleFromToken } from '../../utils/utils';

const ICE_SERVERS = [{ urls: 'stun:stun.l.google.com:19302' }];

/** Plain { type, sdp } for Socket.IO (avoids class instances that serialize poorly). */
function sdpPlain(desc) {
    if (!desc || typeof desc !== 'object') return null;
    const { type, sdp } = desc;
    if (type == null || sdp == null) return null;
    return { type, sdp };
}

function normRole(r) {
    return String(r || 'user')
        .toLowerCase()
        .replace(/[\s-]+/g, '_');
}

/**
 * WebRTC video call: users and sub-admins call an admin; signaling via Nest `/video-call` or optional `api/sockets`.
 */
export default function VideoCallSupport() {
    const { auth, getAuthHeaders } = useAuth();
    const token = auth?.token;
    /** Prefer JWT so sub_admin / user are never wrong when session `auth.role` is stale. */
    const role = roleFromToken(token) ?? normRole(auth?.role);

    /** Persistent Socket.IO for admins (incoming calls). */
    const adminListenerRef = useRef(null);
    /** Ephemeral Socket.IO for callers (user / sub_admin). */
    const callerSocketRef = useRef(null);
    /** Current call id for signaling (ref avoids stale reads in hangUp before React re-renders). */
    const activeCallIdRef = useRef('');
    const pcRef = useRef(null);
    const localStreamRef = useRef(null);
    const remoteVideoRef = useRef(null);
    const localVideoRef = useRef(null);
    /** ICE from peer can arrive before setRemoteDescription; queue then flush. */
    const pendingRemoteIceRef = useRef([]);

    const [status, setStatus] = useState('');
    const [error, setError] = useState('');
    const [incoming, setIncoming] = useState(null);
    const [inCall, setInCall] = useState(false);
    const cleanupMedia = useCallback(() => {
        localStreamRef.current?.getTracks().forEach((t) => t.stop());
        localStreamRef.current = null;
        if (localVideoRef.current) localVideoRef.current.srcObject = null;
        if (remoteVideoRef.current) remoteVideoRef.current.srcObject = null;
        pcRef.current?.close();
        pcRef.current = null;
        pendingRemoteIceRef.current = [];
    }, []);

    const disconnectCallerSocket = useCallback(() => {
        const s = callerSocketRef.current;
        if (s) {
            s.removeAllListeners();
            s.disconnect();
            callerSocketRef.current = null;
        }
    }, []);

    const hangUp = useCallback(() => {
        const cid = activeCallIdRef.current;
        const adminSock = adminListenerRef.current;
        const callerSock = callerSocketRef.current;
        const sock = role === 'admin' ? adminSock : callerSock;
        if (sock?.connected && cid) {
            sock.emit('videocall:end', { callId: cid });
        }
        if (role === 'admin' && adminSock) {
            adminSock.removeAllListeners('videocall:offer');
            adminSock.removeAllListeners('videocall:ended');
            adminSock.removeAllListeners('videocall:candidate');
        }
        cleanupMedia();
        disconnectCallerSocket();
        activeCallIdRef.current = '';
        setInCall(false);
        setIncoming(null);
        setStatus('');
    }, [cleanupMedia, disconnectCallerSocket, role]);

    const flushRemoteIceCandidates = useCallback(async () => {
        const pc = pcRef.current;
        if (!pc?.remoteDescription) return;
        const batch = pendingRemoteIceRef.current;
        pendingRemoteIceRef.current = [];
        for (const cand of batch) {
            try {
                await pc.addIceCandidate(cand);
            } catch {
                /* ignore */
            }
        }
    }, []);

    const resolveAdminUserId = useCallback(async () => {
        const envId = Number(import.meta.env.VITE_ADMIN_USER_ID);
        if (Number.isFinite(envId) && envId > 0) return envId;
        const res = await fetch('/api/users/call-admin-target', { headers: { ...getAuthHeaders() } });
        const raw = await res.text();
        let body;
        try {
            body = raw ? JSON.parse(raw) : null;
        } catch {
            body = null;
        }
        if (!res.ok) {
            const apiMsg =
                body && typeof body === 'object' && (body.message || body.error || body.code)
                    ? String(body.message || body.error || body.code)
                    : '';
            const detail =
                res.status === 404
                    ? ' No admin account in the database.'
                    : res.status === 503
                      ? ' Start the Nest API and database, then retry.'
                      : '';
            throw new Error(
                res.status === 401 || res.status === 403
                    ? 'Not allowed to resolve call target. Sign in again.'
                    : apiMsg || `Could not resolve admin for call (${res.status}).${detail}`,
            );
        }
        const id = Number(body?.adminUserId);
        if (!Number.isFinite(id) || id < 1) {
            throw new Error('Invalid admin id from server. Set VITE_ADMIN_USER_ID in app/.env.');
        }
        return id;
    }, [getAuthHeaders]);

    const ensurePc = useCallback((cid) => {
        if (pcRef.current) return pcRef.current;
        const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
        pc.ontrack = (ev) => {
            if (remoteVideoRef.current && ev.streams[0]) {
                remoteVideoRef.current.srcObject = ev.streams[0];
            }
        };
        pc.onicecandidate = (ev) => {
            const sock = role === 'admin' ? adminListenerRef.current : callerSocketRef.current;
            if (!ev.candidate || !sock?.connected) return;
            const plain =
                typeof ev.candidate.toJSON === 'function' ? ev.candidate.toJSON() : ev.candidate;
            sock.emit('videocall:candidate', { callId: cid, candidate: plain });
        };
        pcRef.current = pc;
        return pc;
    }, [role]);

    const wireIce = useCallback((sock, cid) => {
        sock.removeAllListeners('videocall:candidate');
        sock.on('videocall:candidate', async (data) => {
            if (data?.callId !== cid || !data?.candidate) return;
            const pc = pcRef.current;
            if (!pc) return;
            if (!pc.remoteDescription) {
                pendingRemoteIceRef.current.push(data.candidate);
                return;
            }
            try {
                await pc.addIceCandidate(data.candidate);
            } catch {
                /* ignore */
            }
        });
    }, []);

    const startCallToAdmin = useCallback(async () => {
        if (!token) return;
        setError('');
        setStatus('Connecting…');
        pendingRemoteIceRef.current = [];
        try {
            const adminId = await resolveAdminUserId();
            const cid =
                typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : `call-${Date.now()}`;
            activeCallIdRef.current = cid;

            const s = createVideoSignalSocket(token);
            callerSocketRef.current = s;
            wireIce(s, cid);

            s.on('connect_error', (err) => {
                setError(
                    err?.message ||
                        'Cannot reach video signaling. Start the Nest API (signaling is on /video-call), or set VITE_VIDEO_SIGNAL_URL for a standalone server.',
                );
                disconnectCallerSocket();
                activeCallIdRef.current = '';
                setInCall(false);
                setStatus('');
            });
            s.on('videocall:error', (p) => setError(p?.message || 'Video signaling error'));

            s.on('videocall:accepted', async () => {
                setStatus('In call — media');
                try {
                    const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
                    localStreamRef.current = stream;
                    if (localVideoRef.current) localVideoRef.current.srcObject = stream;
                    const pc = ensurePc(cid);
                    stream.getTracks().forEach((track) => pc.addTrack(track, stream));
                    const offer = await pc.createOffer();
                    await pc.setLocalDescription(offer);
                    s.emit('videocall:offer', { callId: cid, sdp: sdpPlain(pc.localDescription) });
                } catch (e) {
                    setError(e?.message || 'Camera/microphone error');
                    hangUp();
                }
            });

            s.on('videocall:answer', async (data) => {
                if (data?.callId !== cid || !data?.sdp) return;
                try {
                    await pcRef.current?.setRemoteDescription(new RTCSessionDescription(data.sdp));
                    await flushRemoteIceCandidates();
                } catch {
                    /* ignore */
                }
            });

            s.on('videocall:rejected', () => {
                setStatus('Admin declined');
                hangUp();
            });

            s.on('videocall:ended', () => {
                setStatus('Call ended');
                hangUp();
            });

            s.on('connect', () => {
                s.emit('videocall:invite', { targetUserId: adminId, callId: cid }, (ack) => {
                    if (!ack?.ok) setError(ack?.message || 'Invite failed');
                    else setStatus('Ringing admin…');
                });
            });

            s.connect();
            setInCall(true);
        } catch (e) {
            setError(e?.message || 'Failed to start call');
            setStatus('');
            hangUp();
        }
    }, [disconnectCallerSocket, ensurePc, flushRemoteIceCandidates, hangUp, resolveAdminUserId, token, wireIce]);

    const acceptIncoming = useCallback(async () => {
        if (!incoming || !token) return;
        const s = adminListenerRef.current;
        if (!s?.connected) {
            setError('Signaling not connected');
            return;
        }
        const cid = incoming.callId;
        activeCallIdRef.current = cid;
        pendingRemoteIceRef.current = [];
        setIncoming(null);
        setError('');
        setStatus('Answering…');

        s.emit('videocall:accept', { callId: cid }, (ack) => {
            if (!ack?.ok) setError(ack?.message || 'Accept failed');
        });

        wireIce(s, cid);

        async function onOffer(data) {
            if (data?.callId !== cid || !data?.sdp) return;
            s.off('videocall:offer', onOffer);
            try {
                const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
                localStreamRef.current = stream;
                if (localVideoRef.current) localVideoRef.current.srcObject = stream;
                const pc = ensurePc(cid);
                stream.getTracks().forEach((track) => pc.addTrack(track, stream));
                await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
                await flushRemoteIceCandidates();
                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);
                s.emit('videocall:answer', { callId: cid, sdp: sdpPlain(pc.localDescription) });
                setStatus('In call');
                setInCall(true);
            } catch (e) {
                setError(e?.message || 'Could not answer');
                hangUp();
            }
        }

        s.on('videocall:offer', onOffer);

        const onEnded = () => {
            setStatus('Call ended');
            hangUp();
        };
        s.removeAllListeners('videocall:ended');
        s.on('videocall:ended', onEnded);
    }, [ensurePc, flushRemoteIceCandidates, hangUp, incoming, token, wireIce]);

    const rejectIncoming = useCallback(() => {
        if (!incoming) return;
        const s = adminListenerRef.current;
        if (s?.connected) {
            s.emit('videocall:reject', { callId: incoming.callId, targetUserId: incoming.fromUserId });
        }
        setIncoming(null);
    }, [incoming]);

    /** Admin: keep one signaling connection for incoming calls. */
    useEffect(() => {
        if (!token || role !== 'admin') return undefined;

        const s = createVideoSignalSocket(token);
        adminListenerRef.current = s;

        const onIncoming = (payload) => {
            if (payload?.callId) setIncoming(payload);
        };

        s.on('videocall:incoming', onIncoming);
        s.on('videocall:error', (p) => setError(p?.message || ''));
        s.on('connect_error', (err) => {
            setError(
                err?.message ||
                    'Video signaling unreachable. Start the Nest API, or set VITE_VIDEO_SIGNAL_URL and run api/sockets.',
            );
        });

        s.connect();

        return () => {
            s.off('videocall:incoming', onIncoming);
            s.disconnect();
            adminListenerRef.current = null;
        };
    }, [token, role]);

    if (!token) return null;

    const canCallAdmin = role === 'user' || role === 'sub_admin';
    const isAdmin = role === 'admin';

    return (
        <>
            {canCallAdmin ? (
                <Box sx={{ display: 'flex', alignItems: 'center', mr: 1 }}>
                    <Button
                        color="inherit"
                        size="small"
                        startIcon={<VideocamIcon />}
                        onClick={startCallToAdmin}
                        disabled={inCall}
                        sx={{ whiteSpace: 'nowrap' }}
                    >
                        Call admin
                    </Button>
                </Box>
            ) : null}

            {error ? (
                <Alert severity="error" sx={{ position: 'fixed', bottom: 16, right: 16, zIndex: 2000, maxWidth: 360 }}>
                    {error}
                </Alert>
            ) : null}

            {isAdmin ? (
                <Dialog open={Boolean(incoming)} onClose={() => {}} maxWidth="xs" fullWidth>
                    <DialogTitle>Incoming video call</DialogTitle>
                    <DialogContent>
                        <Typography variant="body2">
                            User #{incoming?.fromUserId}
                            {incoming?.fromEmail ? ` (${incoming.fromEmail})` : ''} — role: {incoming?.fromRole}
                        </Typography>
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={rejectIncoming} color="inherit">
                            Decline
                        </Button>
                        <Button onClick={acceptIncoming} variant="contained" color="primary">
                            Accept
                        </Button>
                    </DialogActions>
                </Dialog>
            ) : null}

            <Dialog open={inCall} onClose={() => {}} maxWidth="md" fullWidth>
                <DialogTitle>Video call {status ? `— ${status}` : ''}</DialogTitle>
                <DialogContent>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                        <Box flex={1}>
                            <Typography variant="caption" color="text.secondary">
                                You
                            </Typography>
                            <video
                                ref={localVideoRef}
                                autoPlay
                                playsInline
                                muted
                                style={{ width: '100%', borderRadius: 8, background: '#000' }}
                            />
                        </Box>
                        <Box flex={1}>
                            <Typography variant="caption" color="text.secondary">
                                Peer
                            </Typography>
                            <video
                                ref={remoteVideoRef}
                                autoPlay
                                playsInline
                                style={{ width: '100%', borderRadius: 8, background: '#000' }}
                            />
                        </Box>
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button onClick={hangUp} color="error" variant="contained" startIcon={<CallEndIcon />}>
                        End call
                    </Button>
                </DialogActions>
            </Dialog>
        </>
    );
}
