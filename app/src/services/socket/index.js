import { io } from 'socket.io-client';

const envSocketUrl = String(import.meta.env.VITE_SOCKET_URL || '').trim();

const resolveSocketConfig = () => {
  // Prefer explicit socket URL if provided.
  if (envSocketUrl) {
    const trimmed = envSocketUrl.replace(/\/+$/, '');
    // Allow passing full socket path such as http://host:3000/socket.io
    if (trimmed.endsWith('/socket.io')) {
      return {
        url: trimmed.replace(/\/socket\.io$/, ''),
        path: '/socket.io',
      };
    }
    return { url: trimmed, path: '/socket.io' };
  }

  // Default to same-origin so Vite proxy (/socket.io -> API) handles transport.
  if (typeof window !== 'undefined' && window.location?.origin) {
    return { url: window.location.origin, path: '/socket.io' };
  }

  return null;
};

const SOCKET_CONFIG = resolveSocketConfig();
export const SOCKET_ENABLED = Boolean(SOCKET_CONFIG?.url);

let socket;

export const getSocket = () => {
  if (!SOCKET_ENABLED) {
    return null;
  }

  if (!socket) {
    socket = io(SOCKET_CONFIG.url, {
      path: SOCKET_CONFIG.path,
      autoConnect: false,
      transports: ['websocket', 'polling'],
    });
  }

  return socket;
};
