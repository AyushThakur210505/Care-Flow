import { Server } from 'socket.io';
import jwt from 'jsonwebtoken';

let ioInstance = null;

// Map of userId -> socketId so the server can push incoming-call alerts
// directly to a doctor who is logged in.
const onlineUsers = new Map();

export function initSocket(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: process.env.FRONTEND_URL
        ? process.env.FRONTEND_URL.split(',')
        : '*',
      methods: ['GET', 'POST'],
    },
  });

  // Authenticate every socket connection with the same JWT used by the REST API
  ioInstance.use((socket, next) => {
    try {
      const raw = socket.handshake.auth?.token || socket.handshake.query?.token;
      if (!raw) return next(new Error('Authentication required'));
      const decoded = jwt.verify(raw, process.env.JWT_SECRET);
      socket.user = { id: decoded.id };
      next();
    } catch {
      next(new Error('Invalid token'));
    }
  });

  ioInstance.on('connection', (socket) => {
    const userId = socket.user.id;
    onlineUsers.set(userId, socket.id);

    // Personal room for direct notifications (e.g. incoming emergency call)
    socket.join(`user:${userId}`);

    // ── Patient → Doctor: ring the doctor ──────────────────────────────
    socket.on('emergency:ring', ({ callId, doctorUserId, patient }) => {
      if (!doctorUserId) return;
      ioInstance.to(`user:${doctorUserId}`).emit('emergency:incoming', {
        callId,
        patient,
      });
    });

    // ── Call rooms for WebRTC signaling ────────────────────────────────
    socket.on('call:join', ({ callId }) => {
      if (!callId) return;
      socket.join(`call:${callId}`);
    });

    socket.on('call:leave', ({ callId }) => {
      if (!callId) return;
      socket.leave(`call:${callId}`);
    });

    // Relay WebRTC offer / answer / ICE candidates between the two peers,
    // addressed by the target user's id (delivered to their personal room)
    socket.on('webrtc:signal', ({ callId, toUserId, data }) => {
      if (!callId || !toUserId || !data) return;
      ioInstance.to(`user:${toUserId}`).emit('webrtc:signal', {
        callId,
        fromUserId: socket.user.id,
        data,
      });
    });

    // Doctor accepted the call → notify the waiting patient
    socket.on('call:accepted', ({ callId, toUserId }) => {
      if (!callId || !toUserId) return;
      ioInstance.to(`user:${toUserId}`).emit('call:accepted', {
        callId,
        fromUserId: socket.user.id,
      });
    });

    // Either side ended / declined → notify the other side
    socket.on('call:ended', ({ callId, toUserId, reason }) => {
      if (!callId || !toUserId) return;
      ioInstance.to(`user:${toUserId}`).emit('call:ended', { callId, reason });
    });

    socket.on('disconnect', () => {
      if (onlineUsers.get(userId) === socket.id) {
        onlineUsers.delete(userId);
      }
    });
  });

  return ioInstance;
}

export function getIO() {
  return ioInstance;
}

export function isUserOnline(userId) {
  return onlineUsers.has(String(userId));
}
