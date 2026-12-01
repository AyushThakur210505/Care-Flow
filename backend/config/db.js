import mongoose from 'mongoose';
import dns from 'dns';

// Resolve MongoDB Atlas SRV lookup reliably across Windows networks
dns.setServers(['8.8.8.8', '1.1.1.1']);

let isConnected = false;

const connectDB = async () => {
  if (mongoose.connection.readyState >= 1) {
    return;
  }

  try {
    const conn = await mongoose.connect(process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/doctor-appointment-system');
    isConnected = true;
    console.log(`✅ MongoDB Atlas Connected: ${conn.connection.host}`);
  } catch (error) {
    console.error(`❌ MongoDB Connection Error: ${error.message}`);
    if (process.env.NODE_ENV !== 'production') {
      console.warn('Continuing execution in non-production mode...');
    }
  }
};

export default connectDB;

