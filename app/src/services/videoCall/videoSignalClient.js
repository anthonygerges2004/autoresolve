import { io } from 'socket.io-client';

/**
 * Socket.IO client for WebRTC signaling.
 * - If `VITE_VIDEO_SIGNAL_URL` is set → standalone `api/sockets` (e.g. port 3010).
 * - Else in **dev** → `io('/video-call')` on the Vite origin so `/socket.io` is proxied to Nest (avoids cross-origin WebSocket issues).
 * - Else in **prod** → `VITE_API_URL` + `/video-call` (set `VITE_API_URL` to your public API URL).
 */
export function createVideoSignalSocket(token) {
    const dedicated = String(import.meta.env.VITE_VIDEO_SIGNAL_URL || '').trim();
    const opts = {
        path: '/socket.io',
        autoConnect: false,
        transports: ['websocket', 'polling'],
        auth: { token },
    };
    if (dedicated) {
        return io(dedicated.replace(/\/+$/, ''), opts);
    }
    if (import.meta.env.DEV) {
        return io('/video-call', opts);
    }
    const apiBase = String(import.meta.env.VITE_API_URL || 'http://localhost:3000').trim().replace(/\/+$/, '');
    return io(`${apiBase}/video-call`, opts);
}
