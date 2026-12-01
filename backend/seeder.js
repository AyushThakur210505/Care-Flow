/**
 * Default seed script
 * Usage: node seeder.js
 *
 * Creates the initial admin, patient, and doctor users if they do not exist.
 */

import mongoose from 'mongoose';
import dotenv from 'dotenv';
import dns from 'dns';
import User from './models/User.js';
import Doctor from './models/Doctor.js';

dns.setServers(['8.8.8.8', '1.1.1.1']);
dotenv.config();

const ACCOUNTS = [
  {
    name: 'Admin',
    email: 'admin@healthconnect.com',
    password: 'Admin@123456',
    role: 'admin',
  },
  {
    name: 'Patient User',
    email: 'patient@healthconnect.com',
    password: 'Patient@123',
    role: 'patient',
  },
  {
    name: 'Doctor User',
    email: 'doctor@healthconnect.com',
    password: 'Doctor@123',
    role: 'doctor',
  },
  {
    name: 'Rajesh Sharma',
    email: 'rajesh.gastro@healthconnect.com',
    password: 'Doctor@123',
    role: 'doctor',
    phone: '+91 98765 43210',
    address: 'Apollo Medical Hospital, Wing B'
  },
  {
    name: 'Priya Sen',
    email: 'priya.onco@healthconnect.com',
    password: 'Doctor@123',
    role: 'doctor',
    phone: '+91 98765 43211',
    address: 'Max Cancer & Oncology Center, 4th Floor'
  },
  {
    name: 'Vikram Malhotra',
    email: 'vikram.cardio@healthconnect.com',
    password: 'Doctor@123',
    role: 'doctor',
    phone: '+91 98765 43212',
    address: 'Fortis Heart & Vascular Institute'
  },
];

const SPECIALIST_PROFILES = {
  'doctor@healthconnect.com': {
    specialization: 'General Medicine',
    experience: 8,
    consultationFee: 500,
    availableDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    availableTiming: { start: '09:00', end: '17:00' },
    slotDuration: 30,
    about: 'Experienced in general internal medicine, family wellness, and preventive care.',
    licenseNumber: 'LIC-000123',
    hospitalAffiliation: 'HealthConnect Medical Center',
    verificationStatus: 'approved',
    verified: true,
    emergencyDuty: true,
    isEmergencyActive: true,
    emergencyFee: 499,
  },
  'rajesh.gastro@healthconnect.com': {
    specialization: 'Gastroenterologist',
    experience: 12,
    consultationFee: 800,
    availableDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
    availableTiming: { start: '10:00', end: '18:00' },
    slotDuration: 30,
    about: 'Specialist in digestive diseases, liver disorders, endoscopy, and acid reflux management.',
    licenseNumber: 'LIC-GASTRO-441',
    hospitalAffiliation: 'Apollo Medical Hospital',
    verificationStatus: 'approved',
    verified: true,
    emergencyDuty: false,
    isEmergencyActive: false,
    emergencyFee: 599,
  },
  'priya.onco@healthconnect.com': {
    specialization: 'Oncologist',
    experience: 15,
    consultationFee: 1200,
    availableDays: ['Mon', 'Wed', 'Fri'],
    availableTiming: { start: '11:00', end: '16:00' },
    slotDuration: 45,
    about: 'Senior Medical Oncologist specializing in tumor diagnostics, targeted therapy, and comprehensive cancer care.',
    licenseNumber: 'LIC-ONCO-882',
    hospitalAffiliation: 'Max Cancer & Oncology Center',
    verificationStatus: 'approved',
    verified: true,
    emergencyDuty: false,
    isEmergencyActive: false,
    emergencyFee: 799,
  },
  'vikram.cardio@healthconnect.com': {
    specialization: 'Cardiologist',
    experience: 14,
    consultationFee: 1000,
    availableDays: ['Tue', 'Thu', 'Sat'],
    availableTiming: { start: '09:30', end: '17:30' },
    slotDuration: 30,
    about: 'Consultant Interventional Cardiologist specializing in heart rhythm, hypertension, and preventive cardiology.',
    licenseNumber: 'LIC-CARDIO-911',
    hospitalAffiliation: 'Fortis Heart Institute',
    verificationStatus: 'approved',
    verified: true,
    emergencyDuty: true,
    isEmergencyActive: true,
    emergencyFee: 699,
  },
};

const seed = async () => {
  try {
    await mongoose.connect(process.env.MONGO_URI);
    console.log('✅ Connected to MongoDB');

    for (const account of ACCOUNTS) {
      const existing = await User.findOne({ email: account.email });
      if (existing) {
        console.log(`ℹ️  ${account.role} already exists: ${account.email}`);
        continue;
      }

      await User.create(account);
      console.log(`✅ Created ${account.role}: ${account.email}`);
    }

    for (const [email, profileData] of Object.entries(SPECIALIST_PROFILES)) {
      const doctorUser = await User.findOne({ email });
      if (doctorUser) {
        const existingProfile = await Doctor.findOne({ userId: doctorUser._id });
        if (!existingProfile) {
          await Doctor.create({
            userId: doctorUser._id,
            ...profileData,
          });
          console.log(`✅ Created doctor profile for ${email} (${profileData.specialization})`);
        } else {
          existingProfile.emergencyDuty = profileData.emergencyDuty ?? existingProfile.emergencyDuty;
          existingProfile.isEmergencyActive = profileData.isEmergencyActive ?? existingProfile.isEmergencyActive;
          existingProfile.emergencyFee = profileData.emergencyFee ?? existingProfile.emergencyFee;
          existingProfile.verificationStatus = 'approved';
          existingProfile.verified = true;
          await existingProfile.save();
          console.log(`ℹ️  Doctor profile updated for ${email} (Emergency active: ${existingProfile.isEmergencyActive})`);
        }
      }
    }

    console.log('\n🎉 Seed completed!');
    console.log('─────────────────────────────────');
    console.log('   Admin:   admin@healthconnect.com / Admin@123456');
    console.log('   Patient: patient@healthconnect.com / Patient@123');
    console.log('   Doctor:  doctor@healthconnect.com / Doctor@123');
    console.log('─────────────────────────────────');
    console.log('⚠️  Change these credentials after initial testing.\n');
    process.exit(0);
  } catch (error) {
    console.error('❌ Seeder error:', error.message);
    process.exit(1);
  }
};

seed();
