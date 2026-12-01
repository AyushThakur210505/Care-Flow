import 'dotenv/config';
import http from 'http';
import express from 'express';
import cors from 'cors';
import path from 'path';
import connectDB from './config/db.js';
import { initSocket } from './config/socket.js';
import { startScheduler } from './utils/scheduler.js';
// CareFlow API Server with SMTP Email Support

import authRoutes from './routes/authRoutes.js';
import doctorRoutes from './routes/doctorRoutes.js';
import appointmentRoutes from './routes/appointmentRoutes.js';
import adminRoutes from './routes/adminRoutes.js';
import availabilityRoutes from './routes/availabilityRoutes.js';
import supportRoutes from './routes/supportRoutes.js';
import medicineRoutes from './routes/medicineRoutes.js';
import messageRoutes from './routes/messageRoutes.js';
import aiRoutes from './routes/aiRoutes.js';
import emergencyRoutes from './routes/emergencyRoutes.js';
import reportRoutes from './routes/reportRoutes.js';
import reviewRoutes from './routes/reviewRoutes.js';
import recordsRoutes from './routes/recordsRoutes.js';

// Guard: JWT secret required
if (!process.env.JWT_SECRET) {
  console.error('FATAL ERROR: JWT_SECRET is not defined in environment variables.');
  process.exit(1);
}

// Cloudinary warning (optional safety check)
const cloudinaryVars = [
  'CLOUDINARY_CLOUD_NAME',
  'CLOUDINARY_API_KEY',
  'CLOUDINARY_API_SECRET'
];

const missingCloudinary = cloudinaryVars.filter(
  key => !process.env[key] || process.env[key].startsWith('your_')
);

if (missingCloudinary.length) {
  console.warn(
    `⚠ Cloudinary not configured (${missingCloudinary.join(', ')}). Document uploads may fail.`
  );
}

// Connect DB
connectDB();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use('/uploads', express.static(path.resolve('uploads')));

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/doctors', doctorRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/availability', availabilityRoutes);
app.use('/api/support', supportRoutes);
app.use('/api/medicines', medicineRoutes);
app.use('/api/messages', messageRoutes);
app.use('/api/ai', aiRoutes);
app.use('/api/emergency', emergencyRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/records', recordsRoutes);

// Test route
app.get('/', (req, res) => {
  res.send('API is running...');
});

// Start server (HTTP server shared with Socket.io for WebRTC signaling)
const PORT = process.env.PORT || 5000;

if (process.env.NODE_ENV !== 'test') {
  const server = http.createServer(app);
  initSocket(server);
  server.listen(PORT, () => {
    console.log(`Server running on port ${PORT} (REST + Socket.io signaling)`);
    startScheduler();
  });
}

export default app;