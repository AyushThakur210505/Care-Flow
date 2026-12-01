import express from 'express';
import {
	registerUser, registerDoctorApplication, loginUser, googleAuth, getCurrentUser, updateProfile,
	getMedicationStatus, updateMedicationStatus, forgotPassword, resetPasswordWithOtp,
	sendRegistrationOtp, verifyRegistrationOtp,
} from '../controllers/authController.js';
import { protect, authorizeRoles } from '../middleware/authMiddleware.js';

const router = express.Router();

router.post('/register', registerUser);
router.post('/send-registration-otp', sendRegistrationOtp);
router.post('/verify-registration-otp', verifyRegistrationOtp);
router.post('/doctor-register', registerDoctorApplication);
router.post('/login', loginUser);
router.post('/google', googleAuth);
router.post('/forgot-password', forgotPassword);
router.post('/reset-password', resetPasswordWithOtp);
router.get('/me', protect, getCurrentUser);
router.put('/profile', protect, updateProfile);
router.get('/medications', protect, authorizeRoles('patient'), getMedicationStatus);
router.put('/medications/status', protect, authorizeRoles('patient'), updateMedicationStatus);

export default router;
