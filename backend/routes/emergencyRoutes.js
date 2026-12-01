import express from 'express';
import {
  getPatientEmergencyStatus,
  getActiveEmergencyDoctors,
  startEmergencyCall,
  acceptEmergencyCall,
  rejectEmergencyCall,
  endEmergencyCall,
  waiveEmergencyFee,
  addEmergencyPrescription,
  payEmergencyDue,
  getEmergencyHistory,
  getEmergencyCallStatus,
  postEmergencySignal,
  getEmergencySignals,
  getDoctorActiveEmergencyCall,
  getEmergencyQueueStatus,
  getIceServerConfig,
  getEmergencyDiagnostics,
  cancelEmergencyCallHandler,
} from '../controllers/emergencyController.js';
import EmergencyCall from '../models/EmergencyCall.js';
import { createRazorpayOrder, verifyRazorpaySignature, isRazorpayConfigured } from '../utils/razorpay.js';
import { protect, authorizeRoles } from '../middleware/authMiddleware.js';

const router = express.Router();

router.get('/active-doctors', getActiveEmergencyDoctors);
router.get('/ice-servers', protect, getIceServerConfig);
router.get('/diagnostics', protect, getEmergencyDiagnostics);
router.get('/patient-status', protect, getPatientEmergencyStatus);
router.get('/doctor/active-call', protect, authorizeRoles('doctor'), getDoctorActiveEmergencyCall);
router.get('/history', protect, getEmergencyHistory);
router.get('/queue/:id', protect, authorizeRoles('patient'), getEmergencyQueueStatus);
router.get('/:id/status', protect, getEmergencyCallStatus);
router.get('/:id/signals', protect, getEmergencySignals);
router.post('/:id/signal', protect, postEmergencySignal);

router.post('/start-call', protect, authorizeRoles('patient'), startEmergencyCall);
router.post('/:id/accept', protect, authorizeRoles('doctor'), acceptEmergencyCall);
router.post('/:id/reject', protect, authorizeRoles('doctor'), rejectEmergencyCall);
router.post('/:id/cancel', protect, authorizeRoles('doctor'), cancelEmergencyCallHandler);
router.post('/:id/end-call', protect, endEmergencyCall);
router.post('/:id/prescription', protect, authorizeRoles('doctor'), addEmergencyPrescription);
router.post('/:id/waive', protect, authorizeRoles('doctor'), waiveEmergencyFee);
router.post('/:id/pay', protect, authorizeRoles('patient'), payEmergencyDue);

// ── Razorpay flow for an emergency due ───────────────────────────────────
// Step 1: create an order (returns null order when Razorpay is not configured,
// in which case the client should call /:id/pay to use the mock flow)
router.post('/:id/payment-order', protect, authorizeRoles('patient'), async (req, res) => {
  try {
    const call = await EmergencyCall.findById(req.params.id);
    if (!call) return res.status(404).json({ message: 'Emergency record not found.' });
    if (String(call.patientId) !== String(req.user._id)) {
      return res.status(403).json({ message: 'You can only pay your own emergency dues.' });
    }
    if (call.paymentStatus === 'paid') return res.status(400).json({ message: 'Already paid.' });
    if (call.paymentStatus === 'waived') {
      return res.status(400).json({ message: `This fee was waived: ${call.waiverReason}` });
    }

    if (!isRazorpayConfigured()) {
      return res.json({
        razorpayEnabled: false,
        amount: call.emergencyFee || 499,
        message: 'Razorpay keys not configured. Use the standard Pay flow (mock transaction).',
      });
    }

    const order = await createRazorpayOrder({
      amountRupees: call.emergencyFee || 499,
      receipt: `emg_${call._id}`,
      notes: { type: 'emergency_due', callId: String(call._id), patientId: String(req.user._id) },
    });

    call.razorpayOrderId = order.id;
    await call.save();

    res.json({
      razorpayEnabled: true,
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID,
      prefill: { name: req.user.name, email: req.user.email },
    });
  } catch (error) {
    res.status(error.status || 500).json({ message: error.message });
  }
});

// Step 2: verify the payment signature returned by Razorpay checkout
router.post('/:id/verify-payment', protect, authorizeRoles('patient'), async (req, res) => {
  try {
    const { razorpay_payment_id, razorpay_order_id, razorpay_signature } = req.body;

    const call = await EmergencyCall.findById(req.params.id);
    if (!call) return res.status(404).json({ message: 'Emergency record not found.' });
    if (String(call.patientId) !== String(req.user._id)) {
      return res.status(403).json({ message: 'Not authorised.' });
    }

    const valid = verifyRazorpaySignature({
      paymentId: razorpay_payment_id,
      orderId: razorpay_order_id || call.razorpayOrderId,
      signature: razorpay_signature,
    });

    if (!valid) {
      return res.status(400).json({ message: 'Payment signature verification failed. The payment was not settled.' });
    }

    call.paymentStatus = 'paid';
    call.paidAt = new Date();
    call.paymentMethod = 'razorpay';
    call.paymentProvider = 'razorpay';
    call.razorpayPaymentId = razorpay_payment_id;
    call.razorpayOrderId = razorpay_order_id || call.razorpayOrderId;
    call.transactionId = razorpay_payment_id;
    await call.save();

    res.json({
      success: true,
      callId: call._id,
      paymentStatus: 'paid',
      transactionId: razorpay_payment_id,
      amount: call.emergencyFee || 499,
      message: 'Payment verified and emergency line restored.',
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

export default router;
