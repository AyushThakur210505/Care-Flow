import { io } from 'socket.io-client';

const apiBase = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
// The Socket.io server shares the same host/port as the REST API
export const SOCKET_URL = apiBase.replace(/\/api\/?$/, '');

let socket = null;

function readToken() {
  try {
    const userInfo = localStorage.getItem('userInfo');
    return userInfo ? JSON.parse(userInfo).token || null : null;
  } catch {
    return null;
  }
}

// Shared single connection used by emergency calling (patients and doctors)
export function connectSocket() {
  const token = readToken();
  if (!token) return null;

  if (socket?.connected) return socket;
  if (socket) socket.disconnect();

  socket = io(SOCKET_URL, {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 2000,
  });

  socket.on('connect_error', (err) => {
    console.warn('Socket connection error:', err.message);
  });

  return socket;
}

export function getSocket() {
  return socket && socket.connected ? socket : connectSocket();
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
