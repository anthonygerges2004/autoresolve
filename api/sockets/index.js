/**
 * Standalone Socket.IO server for WebRTC signaling (video calls to admin).
 * Uses the same JWT_SECRET as the Nest API (see ../.env).
 *
 * Default: http://localhost:3010  (path /socket.io)
 * Configure the app with VITE_VIDEO_SIGNAL_URL=http://localhost:3010
 */

require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
require('dotenv').config({ path: require('path').join(__dirname, '.env') });

const http = require('http');
const { Server } = require('socket.io');
const { attachVideoCallHandlers } = require('./videocallsockethandler');

const PORT = Number(process.env.VIDEO_SIGNAL_PORT || process.env.PORT || 3010);
const JWT_SECRET = String(process.env.JWT_SECRET || '').trim();

if (!JWT_SECRET) {
  console.error('[video-signal] FATAL: JWT_SECRET is missing. Set it in api/.env or api/sockets/.env');
  process.exit(1);
}

const httpServer = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, service: 'video-signal' }));
    return;
  }
  res.writeHead(404);
  res.end();
});

const io = new Server(httpServer, {
  path: '/socket.io',
  cors: {
    origin: true,
    credentials: true,
  },
});

attachVideoCallHandlers(io, { jwtSecret: JWT_SECRET });

httpServer.listen(PORT, () => {
  console.log(`[video-signal] listening on http://localhost:${PORT}`);
  console.log(`[video-signal] Socket.IO path /socket.io — use JWT in handshake auth.token`);
});
