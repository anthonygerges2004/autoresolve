import {
  OnGatewayConnection,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import * as jwt from 'jsonwebtoken';
import type { Namespace, Socket } from 'socket.io';

type VideoUser = { id: number; role: string; email?: string };

/**
 * WebRTC signaling on Socket.IO namespace `/video-call` (same HTTP server as Nest, port 3000).
 * Mirrors `api/sockets/videocallsockethandler.js` so the app does not need a separate process unless
 * `VITE_VIDEO_SIGNAL_URL` points at the standalone `api/sockets` server.
 */
@WebSocketGateway({
  namespace: '/video-call',
  cors: { origin: true, credentials: true },
})
export class VideoCallGateway implements OnGatewayConnection {
  @WebSocketServer()
  server!: Namespace;

  private readonly socketsByUserId = new Map<number, Set<Socket>>();

  private jwtSecret(): string {
    return String(process.env.JWT_SECRET || '').trim();
  }

  private normRole(r: unknown) {
    return String(r || 'user')
      .toLowerCase()
      .replace(/[\s-]+/g, '_');
  }

  private verifyToken(token: unknown): VideoUser | null {
    if (!token || typeof token !== 'string') return null;
    const secret = this.jwtSecret();
    if (!secret) return null;
    try {
      const p = jwt.verify(token, secret) as jwt.JwtPayload & { id?: unknown; role?: unknown; email?: unknown };
      const id = Number(p.id);
      if (!Number.isFinite(id)) return null;
      return {
        id,
        role: this.normRole(p.role),
        email: p.email != null ? String(p.email) : undefined,
      };
    } catch {
      return null;
    }
  }

  private addSocket(userId: number, socket: Socket) {
    let set = this.socketsByUserId.get(userId);
    if (!set) {
      set = new Set();
      this.socketsByUserId.set(userId, set);
    }
    set.add(socket);
  }

  private removeSocket(userId: number, socket: Socket) {
    const set = this.socketsByUserId.get(userId);
    if (!set) return;
    set.delete(socket);
    if (set.size === 0) this.socketsByUserId.delete(userId);
  }

  private emitToUser(userId: number, event: string, data: unknown) {
    const set = this.socketsByUserId.get(userId);
    if (!set) return;
    for (const s of set) s.emit(event, data);
  }

  private leaveCallRoom(socket: Socket, callId: string) {
    const cid = String(callId || '').trim();
    if (!cid) return;
    socket.leave(`call-${cid}`);
    const data = socket.data as { activeCallId?: string };
    if (data.activeCallId === cid) delete data.activeCallId;
  }

  handleConnection(socket: Socket) {
    const raw =
      (socket.handshake.auth as { token?: string } | undefined)?.token ||
      (typeof socket.handshake.query?.token === 'string' ? socket.handshake.query.token : '');
    const user = this.verifyToken(raw);
    if (!user) {
      socket.emit('videocall:error', { message: 'Invalid or missing token' });
      socket.disconnect(true);
      return;
    }

    (socket.data as { user: VideoUser }).user = user;
    this.addSocket(user.id, socket);

    socket.emit('videocall:ready', { userId: user.id, role: user.role });

    socket.on('disconnect', () => {
      const data = socket.data as { activeCallId?: string };
      const cid = data.activeCallId;
      if (cid) {
        socket.to(`call-${cid}`).emit('videocall:ended', { callId: cid, reason: 'peer-disconnected' });
      }
      this.removeSocket(user.id, socket);
    });

    socket.on('videocall:invite', (payload: { targetUserId?: unknown; callId?: unknown }, cb?: (r: unknown) => void) => {
      const tid = Number(payload?.targetUserId);
      const cid = String(payload?.callId || '').trim();
      if (!Number.isFinite(tid) || !cid) {
        if (typeof cb === 'function') cb({ ok: false, message: 'targetUserId and callId are required' });
        return;
      }
      const role = user.role;
      if (role !== 'user' && role !== 'sub_admin') {
        if (typeof cb === 'function')
          cb({ ok: false, message: 'Only users or sub-admins can start a call to an admin' });
        return;
      }

      socket.join(`call-${cid}`);
      (socket.data as { activeCallId?: string }).activeCallId = cid;

      this.emitToUser(tid, 'videocall:incoming', {
        callId: cid,
        fromUserId: user.id,
        fromEmail: user.email || null,
        fromRole: role,
      });

      if (typeof cb === 'function') cb({ ok: true });
    });

    socket.on('videocall:accept', (payload: { callId?: unknown }, cb?: (r: unknown) => void) => {
      const cid = String(payload?.callId || '').trim();
      if (!cid) {
        if (typeof cb === 'function') cb({ ok: false, message: 'callId required' });
        return;
      }
      if (user.role !== 'admin') {
        if (typeof cb === 'function') cb({ ok: false, message: 'Only admins can accept incoming calls' });
        return;
      }

      socket.join(`call-${cid}`);
      (socket.data as { activeCallId?: string }).activeCallId = cid;
      this.server.to(`call-${cid}`).emit('videocall:accepted', {
        callId: cid,
        adminUserId: user.id,
      });

      if (typeof cb === 'function') cb({ ok: true });
    });

    socket.on('videocall:reject', (payload: { callId?: unknown; targetUserId?: unknown }) => {
      const cid = String(payload?.callId || '').trim();
      const tid = Number(payload?.targetUserId);
      if (user.role !== 'admin' || !cid || !Number.isFinite(tid)) return;
      this.emitToUser(tid, 'videocall:rejected', { callId: cid });
      this.leaveCallRoom(socket, cid);
    });

    socket.on('videocall:end', (payload: { callId?: unknown }) => {
      const cid = String(payload?.callId || '').trim();
      if (!cid) return;
      socket.to(`call-${cid}`).emit('videocall:ended', { callId: cid, reason: 'hang-up' });
      this.leaveCallRoom(socket, cid);
    });

    socket.on('videocall:offer', (data: { callId?: unknown; sdp?: unknown }) => {
      const callId = String(data?.callId || '').trim();
      const sdp = data?.sdp;
      if (!callId || sdp == null) return;
      socket.to(`call-${callId}`).emit('videocall:offer', {
        callId,
        sdp,
        fromUserId: user.id,
      });
    });

    socket.on('videocall:answer', (data: { callId?: unknown; sdp?: unknown }) => {
      const callId = String(data?.callId || '').trim();
      const sdp = data?.sdp;
      if (!callId || sdp == null) return;
      socket.to(`call-${callId}`).emit('videocall:answer', {
        callId,
        sdp,
        fromUserId: user.id,
      });
    });

    socket.on('videocall:candidate', (data: { callId?: unknown; candidate?: unknown }) => {
      const callId = String(data?.callId || '').trim();
      const candidate = data?.candidate;
      if (!callId || candidate == null) return;
      socket.to(`call-${callId}`).emit('videocall:candidate', {
        callId,
        candidate,
        fromUserId: user.id,
      });
    });
  }
}
