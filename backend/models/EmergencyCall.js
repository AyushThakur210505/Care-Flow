import mongoose from 'mongoose';

const emergencyCallSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doctor',
      // A request can be created while it is still waiting in the priority
      // queue, before any doctor is assigned to it.
      default: null,
    },
    status: {
      type: String,
      enum: ['queued', 'calling', 'connected', 'completed', 'cancelled'],
      default: 'calling',
    },

    // ── Queue / AI priority triage ─────────────────────────────────────
    // When no on-duty doctor is free, the request is queued and later
    // assigned by priority (emergency > high > moderate > low).
    priorityScore: {
      type: Number,
      default: 50, // 0-100, higher = more urgent
    },
    triageUrgency: {
      type: String,
      enum: ['low', 'moderate', 'high', 'emergency', ''],
      default: '',
    },
    queuePosition: {
      type: Number,
      default: null, // recomputed on every status poll
    },
    queuedAt: {
      type: Date,
      default: null,
    },
    assignedAt: {
      type: Date,
      default: null,
    },
    triageSummary: {
      type: String,
      default: '',
    },
    startTime: {
      type: Date,
      default: Date.now,
    },
    // When the doctor actually accepted the call (billing timer starts here)
    connectedAt: {
      type: Date,
      default: null,
    },
    endTime: {
      type: Date,
    },
    durationSeconds: {
      type: Number,
      default: 0,
    },
    // Actual two-way connection time in seconds (excludes ringing/waiting time)
    connectedDurationSeconds: {
      type: Number,
      default: 0,
    },
    emergencyFee: {
      type: Number,
      default: 499,
    },
    paymentStatus: {
      type: String,
      enum: ['unpaid', 'paid', 'waived'],
      default: 'unpaid',
    },
    paymentMethod: {
      type: String,
      enum: ['upi', 'card', 'netbanking', 'cash', 'appointment_bundle', 'razorpay', null],
      default: null,
    },
    paidAt: {
      type: Date,
    },
    paidViaAppointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      default: null,
    },
    transactionId: {
      type: String,
      default: null,
    },
    razorpayOrderId: { type: String, default: null },
    razorpayPaymentId: { type: String, default: null },
    paymentProvider: {
      type: String,
      enum: ['razorpay', 'mock', null],
      default: null,
    },
    reviewedByPatient: {
      type: Boolean,
      default: false,
    },
    symptoms: {
      type: String,
      default: 'Urgent emergency consultation',
    },
    doctorNotes: {
      type: String,
      default: '',
    },
    // Fee policy: calls under 60s of connected time (or dropped due to
    // connection interference) are free. Doctors can also manually waive
    // the fee for a patient within 24 hours of the call ending.
    feeWaived: {
      type: Boolean,
      default: false,
    },
    waiverReason: {
      type: String,
      default: '',
    },
    waivedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    waivedAt: {
      type: Date,
      default: null,
    },
    connectionQuality: {
      type: String,
      enum: ['good', 'interfered', 'dropped', null],
      default: null,
    },
    // Doctors who have already declined this request. The queue engine will
    // never hand the call back to a doctor listed here, which prevents the
    // "call comes back again and again" loop after a decline.
    declinedBy: {
      type: [mongoose.Schema.Types.ObjectId],
      ref: 'Doctor',
      default: [],
    },
    // Minimum connected-call duration (seconds) below which no fee is charged
    minChargeableSeconds: {
      type: Number,
      default: 60,
    },

    // ── WebRTC REST signaling fallback buffer ──────────────────────────
    // Mirrors Socket.io webrtc:signal events so calls still connect even if
    // a socket drops or misses an early SDP offer/answer/ICE candidate.
    rtcSignalSeq: {
      type: Number,
      default: 0,
    },
    rtcSignals: {
      type: [
        {
          seq: { type: Number, required: true },
          msgId: { type: String, default: '' },
          fromUserId: { type: String, required: true },
          toUserId: { type: String, default: '' },
          data: { type: mongoose.Schema.Types.Mixed, required: true },
          createdAt: { type: Date, default: Date.now },
        },
      ],
      default: [],
    },

    // ── E-prescription issued during / right after the call ────────────
    prescription: {
      diagnosis: { type: String, default: '' },
      advice: { type: String, default: '' },
      medicines: [
        {
          name: { type: String, required: true },
          dosage: { type: String, default: '' }, // e.g. "1-0-1"
          duration: { type: Number, default: 3 }, // days
          startDate: { type: String, default: '' }, // YYYY-MM-DD
        },
      ],
      followUpDate: { type: String, default: '' }, // YYYY-MM-DD
      issuedAt: { type: Date, default: null },
    },
  },
  {
    timestamps: true,
  }
);

// Index for quickly looking up unpaid emergency dues for a patient
emergencyCallSchema.index({ patientId: 1, paymentStatus: 1 });

const EmergencyCall = mongoose.model('EmergencyCall', emergencyCallSchema);
export default EmergencyCall;
