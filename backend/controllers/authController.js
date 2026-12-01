import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import Appointment from '../models/Appointment.js';
import Doctor from '../models/Doctor.js';
import EmailVerification from '../models/EmailVerification.js';
import {
  sendDoctorApplicationReceivedEmail,
  sendPasswordResetOtpEmail,
  sendRegistrationOtpEmail,
} from '../utils/emailService.js';

const publicUser = (user, doctor = null) => ({
  _id: user._id,
  name: user.name,
  email: user.email,
  role: user.role,
  phone: user.phone || '',
  dateOfBirth: user.dateOfBirth || '',
  gender: user.gender || '',
  address: user.address || '',
  profilePhoto: user.profilePhoto || '',
  verificationStatus: doctor ? doctor.verificationStatus : (user.role === 'doctor' ? 'pending' : 'approved'),
  doctorProfile: doctor ? {
    _id: doctor._id,
    specialization: doctor.specialization,
    experience: doctor.experience,
    qualification: doctor.qualification,
    medicalCollege: doctor.medicalCollege,
    graduationYear: doctor.graduationYear,
    councilRegistrationNumber: doctor.councilRegistrationNumber,
    issuingCouncil: doctor.issuingCouncil,
    currentHospital: doctor.currentHospital,
    consultationFee: doctor.consultationFee,
    consultationType: doctor.consultationType,
    languages: doctor.languages,
    clinicName: doctor.clinicName,
    clinicAddress: doctor.clinicAddress,
    clinicCity: doctor.clinicCity,
    clinicState: doctor.clinicState,
    clinicContact: doctor.clinicContact,
    documents: doctor.documents,
    verificationStatus: doctor.verificationStatus,
    verified: doctor.verified,
    verificationNote: doctor.verificationNote,
    appliedAt: doctor.appliedAt,
  } : null,
});

// Generate JWT
const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, {
    expiresIn: '30d',
  });
};

// @desc    Auth user & get token
// @route   POST /api/auth/login
export const loginUser = async (req, res) => {
  try {
    const email = req.body.email?.trim().toLowerCase();
    const { password, role: requestedRole } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required.' });
    }
    const user = await User.findOne({ email });

    if (!user || !(await user.matchPassword(password))) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    if (requestedRole && user.role !== requestedRole && user.role !== 'admin') {
      return res.status(403).json({
        message: `This account is registered as a ${user.role.toUpperCase()}, not a ${requestedRole.toUpperCase()}. Please select the ${user.role === 'doctor' ? 'Doctor' : 'Patient'} tab to sign in.`,
      });
    }

    let doctor = null;
    if (user.role === 'doctor') {
      doctor = await Doctor.findOne({ userId: user._id });
    }

    res.json({ ...publicUser(user, doctor), token: generateToken(user._id) });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Send verification OTP to email during registration
// @route   POST /api/auth/send-registration-otp
export const sendRegistrationOtp = async (req, res) => {
  try {
    const email = req.body.email?.trim().toLowerCase();
    if (!email || !email.includes('@')) {
      return res.status(400).json({ message: 'A valid email address is required.' });
    }

    const userExists = await User.findOne({ email });
    if (userExists) {
      return res.status(400).json({ message: 'An account with this email already exists. Please sign in.' });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();

    await EmailVerification.findOneAndUpdate(
      { email },
      {
        otp,
        verified: false,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    await sendRegistrationOtpEmail({ email, otp });

    res.json({ message: `Verification code sent to ${email}. Please check your inbox.` });
  } catch (error) {
    console.error('sendRegistrationOtp error:', error);
    res.status(500).json({ message: 'Failed to send verification code. Please try again.' });
  }
};

// @desc    Verify OTP code for registration
// @route   POST /api/auth/verify-registration-otp
export const verifyRegistrationOtp = async (req, res) => {
  try {
    const email = req.body.email?.trim().toLowerCase();
    const otp = req.body.otp?.trim();

    if (!email || !otp) {
      return res.status(400).json({ message: 'Email and OTP code are required.' });
    }

    const record = await EmailVerification.findOne({ email });
    if (!record || !record.otp) {
      return res.status(400).json({ message: 'Verification code not found or expired. Please click Verify to request a new code.' });
    }

    if (record.expiresAt && new Date() > new Date(record.expiresAt)) {
      return res.status(400).json({ message: 'Verification code has expired. Please request a new code.' });
    }

    if (record.otp !== otp) {
      return res.status(400).json({ message: 'Incorrect OTP code. Please check your email and try again.' });
    }

    record.verified = true;
    await record.save();

    const verificationToken = jwt.sign(
      { email, purpose: 'email_verification' },
      process.env.JWT_SECRET,
      { expiresIn: '30m' }
    );

    res.json({
      message: 'Email verified successfully! You can now set your password.',
      verificationToken,
    });
  } catch (error) {
    console.error('verifyRegistrationOtp error:', error);
    res.status(500).json({ message: 'Failed to verify code. Please try again.' });
  }
};

// @desc    Register a new user
// @route   POST /api/auth/register
export const registerUser = async (req, res) => {
  try {
    const name = req.body.name?.trim();
    const email = req.body.email?.trim().toLowerCase();
    const { password, verificationToken } = req.body;
    const role = req.body.role === 'doctor' ? 'doctor' : 'patient';

    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required.' });
    }
    if (password.length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters.' });
    }

    // Require email verification via OTP to prevent fake account creation
    let isVerified = false;
    if (verificationToken) {
      try {
        const decoded = jwt.verify(verificationToken, process.env.JWT_SECRET);
        if (decoded.email === email && decoded.purpose === 'email_verification') {
          isVerified = true;
        }
      } catch (e) {
        // Token invalid or expired
      }
    }

    if (!isVerified) {
      const record = await EmailVerification.findOne({ email, verified: true });
      if (record) {
        isVerified = true;
      }
    }

    if (!isVerified) {
      return res.status(400).json({
        message: 'Please verify your email address with the OTP before creating an account.',
      });
    }

    const userExists = await User.findOne({ email });
    if (userExists) {
      return res.status(400).json({ message: 'An account with this email already exists.' });
    }

    const user = await User.create({
      name,
      email,
      password,
      role: role || 'patient',
    });

    if (user) {
      await EmailVerification.deleteMany({ email });
      res.status(201).json({ ...publicUser(user), token: generateToken(user._id) });
    } else {
      res.status(400).json({ message: 'Invalid user data' });
    }
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

export const getCurrentUser = async (req, res) => {
  res.json(publicUser(req.user));
};

export const updateProfile = async (req, res) => {
  try {
    const allowedFields = ['name', 'phone', 'dateOfBirth', 'gender', 'address', 'profilePhoto'];
    const updates = Object.fromEntries(
      allowedFields
        .filter((field) => req.body[field] !== undefined)
        .map((field) => [field, typeof req.body[field] === 'string' ? req.body[field].trim() : req.body[field]])
    );
    if (updates.name !== undefined && !updates.name) {
      return res.status(400).json({ message: 'Name cannot be empty.' });
    }
    const user = await User.findByIdAndUpdate(req.user._id, { $set: updates }, { returnDocument: 'after', runValidators: true });
    res.json(publicUser(user));
  } catch (error) {
    res.status(400).json({ message: error.message });
  }
};

export const getMedicationStatus = async (req, res) => {
  const appointments = await Appointment.find({ userId: req.user._id, 'medicines.0': { $exists: true } }).select('medicines').lean();
  const medications = appointments.flatMap(({ medicines = [] }) => medicines).map((medicine) => ({
    key: `${medicine.name}|${medicine.dosage}`,
    name: medicine.name,
    dosage: medicine.dosage,
    duration: medicine.duration,
    startDate: medicine.startDate,
  }));
  const unique = [...new Map(medications.map((medicine) => [medicine.key, medicine])).values()];
  const today = new Date().toISOString().slice(0, 10);
  const status = (req.user.medicationStatus || []).filter((entry) => entry.date === today);
  res.json(unique.map((medicine) => ({ ...medicine, taken: status.find((entry) => entry.key === medicine.key)?.taken || false })));
};

export const updateMedicationStatus = async (req, res) => {
  const { key, taken, date = new Date().toISOString().slice(0, 10) } = req.body;
  if (!key || typeof taken !== 'boolean') return res.status(400).json({ message: 'Medication key and taken status are required.' });
  const user = req.user;
  const existing = user.medicationStatus.find((entry) => entry.key === key && entry.date === date);
  if (existing) {
    existing.taken = taken;
    existing.updatedAt = new Date();
  } else {
    user.medicationStatus.push({ key, date, taken });
  }
  await user.save();
  res.json({ key, date, taken });
};

// @desc    Google Sign-In / Sign-Up
// @route   POST /api/auth/google
export const googleAuth = async (req, res) => {
  try {
    const { credential, email: rawEmail, name: rawName, profilePhoto: rawPhoto, googleId: rawGoogleId, role: rawRole, mode: rawMode } = req.body;
    let email, name, profilePhoto, googleId;

    if (credential) {
      const decoded = jwt.decode(credential);
      if (!decoded || !decoded.email) {
        return res.status(400).json({ message: 'Invalid Google credential token.' });
      }
      email = decoded.email.toLowerCase().trim();
      name = decoded.name || 'Google User';
      profilePhoto = decoded.picture || '';
      googleId = decoded.sub;
    } else {
      if (!rawEmail) {
        return res.status(400).json({ message: 'Google email is required.' });
      }
      email = rawEmail.toLowerCase().trim();
      name = rawName || 'Google User';
      profilePhoto = rawPhoto || '';
      googleId = rawGoogleId || `google_${Date.now()}`;
    }

    const requestedRole = rawRole === 'doctor' ? 'doctor' : 'patient';
    const mode = rawMode || 'signin';

    let user = await User.findOne({ $or: [{ email }, { googleId }] });

    // Mode 1: User is trying to SIGN IN
    if (mode === 'signin') {
      if (!user) {
        return res.status(404).json({
          message: `No account found for ${email}. Please switch to "Create an account" below to sign up as a ${requestedRole === 'doctor' ? 'Doctor' : 'Patient'}.`,
        });
      }

      // Role check: Ensure patient isn't logging into doctor portal or vice versa
      if (user.role !== requestedRole && user.role !== 'admin') {
        return res.status(403).json({
          message: `This account is registered as a ${user.role.toUpperCase()}, not a ${requestedRole.toUpperCase()}. Please select the "${user.role === 'doctor' ? 'Doctor' : 'Patient'}" tab to sign in.`,
        });
      }

      let modified = false;
      if (!user.googleId && googleId) {
        user.googleId = googleId;
        user.authProvider = 'google';
        modified = true;
      }
      if (!user.profilePhoto && profilePhoto) {
        user.profilePhoto = profilePhoto;
        modified = true;
      }
      if (modified) {
        await user.save();
      }

      let doctor = null;
      if (user.role === 'doctor') {
        doctor = await Doctor.findOne({ userId: user._id });
      }

      return res.status(200).json({
        ...publicUser(user, doctor),
        token: generateToken(user._id),
      });
    }

    // Mode 2: User is trying to CREATE AN ACCOUNT (Sign Up)
    if (user) {
      return res.status(400).json({
        message: `An account already exists for ${email} as a ${user.role.toUpperCase()}. Please switch to "Sign in" under the ${user.role === 'doctor' ? 'Doctor' : 'Patient'} tab.`,
      });
    }

    // Special handling: Doctors signing up with Google MUST complete Section A-E credentials!
    if (requestedRole === 'doctor') {
      return res.status(200).json({
        requiresDoctorApplication: true,
        googleData: {
          name,
          email,
          profilePhoto,
          googleId,
        },
        message: 'Google credentials verified! Please complete your medical qualifications and practice details to submit your doctor application for verification.',
      });
    }

    // Create new patient with Google
    user = await User.create({
      name,
      email,
      googleId,
      authProvider: 'google',
      role: 'patient',
      profilePhoto,
    });

    return res.status(201).json({
      ...publicUser(user),
      token: generateToken(user._id),
    });
  } catch (error) {
    console.error('Google Auth Error:', error);
    return res.status(500).json({ message: 'Google authentication failed.', error: error.message });
  }
};

// @desc    Register a new doctor with comprehensive 5-section verification dossier
// @route   POST /api/auth/doctor-register
export const registerDoctorApplication = async (req, res) => {
  try {
    const {
      // Section A — Personal
      name, email, phone, dateOfBirth, gender, password, profilePhoto, googleId, authProvider,
      // Section B — Medical Qualifications
      qualification, medicalCollege, graduationYear, councilRegistrationNumber, issuingCouncil,
      // Section C — Professional Details
      specialization, experience, currentHospital, consultationFee, consultationType, languages, about,
      // Section D — Practice and Clinic Details
      clinicName, clinicAddress, clinicCity, clinicState, clinicContact, availableDays, availableTiming,
      // Section E — Verification Documents
      documents,
    } = req.body;

    const cleanEmail = email?.trim().toLowerCase();
    if (!name?.trim() || !cleanEmail) {
      return res.status(400).json({ message: 'Full legal name and email address are required.' });
    }

    if (!googleId && (!password || password.length < 6)) {
      return res.status(400).json({ message: 'Password must be at least 6 characters long.' });
    }

    if (!councilRegistrationNumber?.trim()) {
      return res.status(400).json({ message: 'Medical council registration number is required for verification.' });
    }

    if (!qualification?.trim()) {
      return res.status(400).json({ message: 'Highest medical qualification is required (e.g. MBBS, MD, MS).' });
    }

    const existingUser = await User.findOne({ email: cleanEmail });
    if (existingUser) {
      return res.status(400).json({
        message: `An account already exists for ${cleanEmail}. Please switch to "Sign in".`,
      });
    }

    // Require email verification via OTP for non-Google doctor registrations
    if (!googleId) {
      const { verificationToken } = req.body;
      let isVerified = false;
      if (verificationToken) {
        try {
          const decoded = jwt.verify(verificationToken, process.env.JWT_SECRET);
          if (decoded.email === cleanEmail && decoded.purpose === 'email_verification') {
            isVerified = true;
          }
        } catch (e) {
          // Token invalid or expired
        }
      }

      if (!isVerified) {
        const record = await EmailVerification.findOne({ email: cleanEmail, verified: true });
        if (record) {
          isVerified = true;
        }
      }

      if (!isVerified) {
        return res.status(400).json({
          message: 'Please verify your email address with the OTP before submitting your application.',
        });
      }
    }

    // 1. Create User
    const user = await User.create({
      name: name.trim(),
      email: cleanEmail,
      phone: phone?.trim() || '',
      dateOfBirth: dateOfBirth || '',
      gender: gender || '',
      password: password || undefined,
      googleId: googleId || null,
      authProvider: authProvider || (googleId ? 'google' : 'local'),
      role: 'doctor',
      profilePhoto: profilePhoto || '',
    });

    // 2. Format Documents
    const formattedDocs = {
      registrationCertificate: {
        url: documents?.registrationCertificate?.url || documents?.registrationCertificate || '',
        originalName: documents?.registrationCertificate?.originalName || 'Medical Registration Certificate',
      },
      degreeCertificate: {
        url: documents?.degreeCertificate?.url || documents?.degreeCertificate || '',
        originalName: documents?.degreeCertificate?.originalName || 'Medical Degree Certificate',
      },
      governmentId: {
        url: documents?.governmentId?.url || documents?.governmentId || '',
        originalName: documents?.governmentId?.originalName || 'Government ID Proof',
      },
      specialistCertificate: {
        url: documents?.specialistCertificate?.url || documents?.specialistCertificate || '',
        originalName: documents?.specialistCertificate?.originalName || 'Specialist Qualification Certificate',
      },
      licenseDocument: {
        url: documents?.registrationCertificate?.url || documents?.registrationCertificate || '',
        originalName: documents?.registrationCertificate?.originalName || 'Medical Registration Certificate',
      },
      medicalDegree: {
        url: documents?.degreeCertificate?.url || documents?.degreeCertificate || '',
        originalName: documents?.degreeCertificate?.originalName || 'Medical Degree Certificate',
      },
    };

    // 3. Create Doctor Profile with pending verification
    const doctor = await Doctor.create({
      userId: user._id,
      qualification: qualification?.trim() || 'MBBS',
      medicalCollege: medicalCollege?.trim() || '',
      graduationYear: Number(graduationYear) || new Date().getFullYear(),
      councilRegistrationNumber: councilRegistrationNumber?.trim() || '',
      issuingCouncil: issuingCouncil?.trim() || '',
      licenseNumber: councilRegistrationNumber?.trim() || '',
      specialization: specialization?.trim() || 'General Medicine',
      experience: Number(experience) || 1,
      currentHospital: currentHospital?.trim() || '',
      hospitalAffiliation: currentHospital?.trim() || '',
      consultationFee: Number(consultationFee) || 500,
      consultationType: consultationType || 'both',
      languages: Array.isArray(languages) ? languages : (languages ? languages.split(',').map((s) => s.trim()) : ['English']),
      about: about?.trim() || '',
      clinicName: clinicName?.trim() || '',
      clinicAddress: clinicAddress?.trim() || '',
      clinicCity: clinicCity?.trim() || '',
      clinicState: clinicState?.trim() || '',
      clinicContact: clinicContact?.trim() || '',
      availableDays: availableDays || ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
      availableTiming: availableTiming || { start: '09:00', end: '17:00' },
      documents: formattedDocs,
      verificationStatus: 'pending',
      verified: false,
      appliedAt: new Date(),
    });

    // 4. Send Confirmation Email to Doctor
    sendDoctorApplicationReceivedEmail({
      name: user.name,
      email: user.email,
      councilRegistrationNumber: doctor.councilRegistrationNumber,
      specialization: doctor.specialization,
      qualification: doctor.qualification,
    }).catch((err) => console.error('Application received email error:', err.message));

    // Invalidate used verification record
    await EmailVerification.deleteMany({ email: cleanEmail });

    return res.status(201).json({
      ...publicUser(user, doctor),
      token: generateToken(user._id),
      message: 'Doctor application submitted successfully! Your credentials are now pending review by the medical board.',
    });
  } catch (error) {
    console.error('Doctor registration error:', error);
    return res.status(500).json({ message: 'Failed to submit doctor application.', error: error.message });
  }
};

// @desc    Request Password Reset OTP
// @route   POST /api/auth/forgot-password
export const forgotPassword = async (req, res) => {
  try {
    const email = req.body.email?.trim().toLowerCase();
    if (!email) {
      return res.status(400).json({ message: 'Email address is required.' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ message: "Account doesn't exist" });
    }

    // Generate secure 6-digit OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    user.resetPasswordOtp = otp;
    user.resetPasswordOtpExpires = new Date(Date.now() + 10 * 60 * 1000); // 10 minutes
    await user.save();

    // Send OTP email
    sendPasswordResetOtpEmail({
      name: user.name,
      email: user.email,
      otp,
    }).catch((err) => console.error('OTP email error:', err.message));

    return res.status(200).json({
      message: 'A 6-digit verification code has been sent to your email address.',
    });
  } catch (error) {
    console.error('Forgot password error:', error);
    return res.status(500).json({ message: 'Failed to process forgot password request.', error: error.message });
  }
};

// @desc    Verify OTP and Reset Password
// @route   POST /api/auth/reset-password
export const resetPasswordWithOtp = async (req, res) => {
  try {
    const email = req.body.email?.trim().toLowerCase();
    const { otp, newPassword, confirmPassword } = req.body;

    if (!email) {
      return res.status(400).json({ message: 'Email address is required.' });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ message: "Account doesn't exist" });
    }

    if (!otp?.trim()) {
      return res.status(400).json({ message: 'Verification OTP is required.' });
    }

    if (!user.resetPasswordOtp || !user.resetPasswordOtpExpires || user.resetPasswordOtpExpires < new Date()) {
      return res.status(400).json({ message: 'The OTP has expired or is invalid. Please request a new verification code.' });
    }

    if (user.resetPasswordOtp.trim() !== otp.trim()) {
      return res.status(400).json({ message: 'Incorrect OTP. Please enter the valid code sent to your email.' });
    }

    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters long.' });
    }

    if (confirmPassword && newPassword !== confirmPassword) {
      return res.status(400).json({ message: 'Passwords do not match.' });
    }

    // Update password (Mongoose pre-save hook hashes password with bcrypt!)
    user.password = newPassword;
    user.resetPasswordOtp = null;
    user.resetPasswordOtpExpires = null;
    await user.save();

    return res.status(200).json({
      message: 'Password reset successful! You can now sign in with your new password.',
    });
  } catch (error) {
    console.error('Reset password error:', error);
    return res.status(500).json({ message: 'Failed to reset password.', error: error.message });
  }
};

