/**
 * @param {import('socket.io').Server} io
 * @param {{ jwtSecret: string }} opts
 */
function attachVideoCallHandlers(io, { jwtSecret }) {
  const jwt = require('jsonwebtoken');

  /** @type {Map<number, Set<import('socket.io').Socket>>} */
  const socketsByUserId = new Map();

  const normRole = (r) => String(r || 'user').toLowerCase().replace(/[\s-]+/g, '_');

  function verifyToken(token) {
    if (!token || typeof token !== 'string') return null;
    try {
      const p = jwt.verify(token, jwtSecret);
      const id = Number(p.id);
      if (!Number.isFinite(id)) return null;
      return { id, role: normRole(p.role), email: p.email ? String(p.email) : undefined };
    } catch {
      return null;
    }
  }

  function addSocket(userId, socket) {
    let set = socketsByUserId.get(userId);
    if (!set) {
      set = new Set();
      socketsByUserId.set(userId, set);
    }
    set.add(socket);
  }

  function removeSocket(userId, socket) {
    const set = socketsByUserId.get(userId);
    if (!set) return;
    set.delete(socket);
    if (set.size === 0) socketsByUserId.delete(userId);
  }

  function emitToUser(userId, event, data) {
    const set = socketsByUserId.get(userId);
    if (!set) return;
    for (const s of set) s.emit(event, data);
  }

  function leaveCallRoom(socket, callId) {
    const cid = String(callId || '').trim();
    if (!cid) return;
    socket.leave(`call-${cid}`);
    if (socket.data.activeCallId === cid) delete socket.data.activeCallId;
  }

  io.on('connection', (socket) => {
    const raw =
      socket.handshake.auth?.token ||
      (typeof socket.handshake.query?.token === 'string' ? socket.handshake.query.token : '');
    const user = verifyToken(raw);
    if (!user) {
      socket.emit('videocall:error', { message: 'Invalid or missing token' });
      socket.disconnect(true);
      return;
    }

    socket.data.user = user;
    addSocket(user.id, socket);

    socket.emit('videocall:ready', { userId: user.id, role: user.role });

    socket.on('disconnect', () => {
      const cid = socket.data.activeCallId;
      if (cid) {
        socket.to(`call-${cid}`).emit('videocall:ended', { callId: cid, reason: 'peer-disconnected' });
      }
      removeSocket(user.id, socket);
    });

    /**
     * Caller (user | sub_admin) invites an admin by database user id.
     * Caller joins the call room immediately so signaling can proceed after accept.
     */
    socket.on('videocall:invite', (payload, cb) => {
      const { targetUserId, callId } = payload || {};
      const tid = Number(targetUserId);
      const cid = String(callId || '').trim();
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
      socket.data.activeCallId = cid;

      emitToUser(tid, 'videocall:incoming', {
        callId: cid,
        fromUserId: user.id,
        fromEmail: user.email || null,
        fromRole: role,
      });

      if (typeof cb === 'function') cb({ ok: true });
    });

    /** Admin joins the room and notifies the caller to start WebRTC negotiation. */
    socket.on('videocall:accept', (payload, cb) => {
      const { callId } = payload || {};
      const cid = String(callId || '').trim();
      if (!cid) {
        if (typeof cb === 'function') cb({ ok: false, message: 'callId required' });
        return;
      }
      if (user.role !== 'admin') {
        if (typeof cb === 'function') cb({ ok: false, message: 'Only admins can accept incoming calls' });
        return;
      }

      socket.join(`call-${cid}`);
      socket.data.activeCallId = cid;
      io.to(`call-${cid}`).emit('videocall:accepted', {
        callId: cid,
        adminUserId: user.id,
      });

      if (typeof cb === 'function') cb({ ok: true });
    });

    socket.on('videocall:reject', (payload) => {
      const { callId, targetUserId } = payload || {};
      const cid = String(callId || '').trim();
      const tid = Number(targetUserId);
      if (user.role !== 'admin' || !cid || !Number.isFinite(tid)) return;
      emitToUser(tid, 'videocall:rejected', { callId });
      leaveCallRoom(socket, cid);
    });

    socket.on('videocall:end', (payload) => {
      const cid = String(payload?.callId || '').trim();
      if (!cid) return;
      socket.to(`call-${cid}`).emit('videocall:ended', { callId: cid, reason: 'hang-up' });
      leaveCallRoom(socket, cid);
    });

    /** Relay WebRTC SDP / ICE inside the call room (both peers must have joined). */
    socket.on('videocall:offer', (data) => {
      const callId = String(data?.callId || '').trim();
      const sdp = data?.sdp;
      if (!callId || sdp == null) return;
      socket.to(`call-${callId}`).emit('videocall:offer', {
        callId,
        sdp,
        fromUserId: user.id,
      });
    });

    socket.on('videocall:answer', (data) => {
      const callId = String(data?.callId || '').trim();
      const sdp = data?.sdp;
      if (!callId || sdp == null) return;
      socket.to(`call-${callId}`).emit('videocall:answer', {
        callId,
        sdp,
        fromUserId: user.id,
      });
    });

    socket.on('videocall:candidate', (data) => {
      const callId = String(data?.callId || '').trim();
      const candidate = data?.candidate;
      if (!callId || candidate == null) return;
      socket.to(`call-${callId}`).emit('videocall:candidate', {
        callId,
        candidate,
        fromUserId: user.id,
      });
    });
  });
}

module.exports = { attachVideoCallHandlers };
