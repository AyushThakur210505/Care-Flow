import mongoose from 'mongoose';

const appointmentSchema = new mongoose.Schema(
  {
    userId: { // The Patient
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      ref: 'User',
    },
    doctorId: { // The Doctor 
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      ref: 'Doctor',
    },
    date: {
      type: String, // YYYY-MM-DD
      required: true,
    },
    time: {
      type: String, // HH:MM
      required: true,
    },
    status: {
      type: String,
      enum: ['pending', 'confirmed', 'cancelled', 'completed'],
      default: 'pending',
    },
    reason: {
      type: String,
      required: true,
    },
    prescription: {
      type: String,
      default: '',
    },
    medicines: [{
      name: { type: String, required: true },
      dosage: { type: String, required: true }, // e.g., "1-0-1"
      duration: { type: Number, required: true }, // number of days
      startDate: { type: String, required: true }, // YYYY-MM-DD
    }],

    // ── Payment ──────────────────────────────────────────────────────────
    paymentStatus: {
      type: String,
      enum: ['unpaid', 'paid', 'pay_at_clinic', 'failed'],
      default: 'unpaid',
    },
    paymentMethod: {
      type: String,
      enum: ['upi', 'card', 'netbanking', 'cash', null],
      default: null,
    },
    mockTransactionId: {
      type: String,
      default: null,
    },
    // Slot held for 15 min while patient completes payment; expires → auto-release
    reservationExpiresAt: {
      type: Date,
      default: () => new Date(Date.now() + 15 * 60 * 1000), // 15 minutes from creation
    },

    // ── Automated appointment reminders (24h before the visit) ─────────
    reminderSentAt: {
      type: Date,
      default: null,
    },

    // ── Razorpay payment linkage (mock ids used when keys are absent) ──
    razorpayOrderId: { type: String, default: null },
    razorpayPaymentId: { type: String, default: null },
    paymentProvider: {
      type: String,
      enum: ['razorpay', 'mock', null],
      default: null,
    },
    reviewed: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

// Index to efficiently find and clean up expired pending reservations
appointmentSchema.index({ reservationExpiresAt: 1, paymentStatus: 1 });

const Appointment = mongoose.model('Appointment', appointmentSchema);
export default Appointment;
