import mongoose from 'mongoose';
import dns from 'dns';

// Resolve MongoDB Atlas SRV lookup reliably across Windows networks
if (process.platform === 'win32') {
  dns.setServers(['8.8.8.8', '1.1.1.1']);
}

let connectionPromise = null;

const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }
  if (connectionPromise) {
    return connectionPromise;
  }

  const uri = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/doctor-appointment-system';
  connectionPromise = mongoose
    .connect(uri, { serverSelectionTimeoutMS: 10000 })
    .then((conn) => {
      console.log(`✅ MongoDB Atlas Connected: ${conn.connection.host}`);
      return conn.connection;
    })
    .catch((error) => {
      connectionPromise = null;
      console.error(`❌ MongoDB Connection Error: ${error.message}`);
      if (process.env.VERCEL || process.env.NODE_ENV === 'production') {
        throw error;
      }
      console.warn('Continuing execution in non-production mode...');
      return null;
    });

  return connectionPromise;
};

export default connectDB;

