import { io } from 'socket.io-client';
import { API_BASE_URL } from './api';

// The Socket.io server shares the same host/port as the REST API
export const SOCKET_URL = (import.meta.env.VITE_SOCKET_URL || API_BASE_URL).trim().replace(/\/api\/?$/, '').replace(/\/+$/, '');

let socket = null;
let socketToken = null;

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

  if (socket && socketToken === token && (socket.connected || socket.active)) {
    return socket;
  }
  if (socket) socket.disconnect();

  socketToken = token;
  socket = io(SOCKET_URL, {
    auth: { token },
    transports: ['polling', 'websocket'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 1500,
    reconnectionDelayMax: 10000,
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
    socketToken = null;
  }
}
