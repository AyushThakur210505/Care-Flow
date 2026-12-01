import mongoose from 'mongoose';

const documentSlot = {
  url:          { type: String, default: '' },
  publicId:     { type: String, default: '' },
  originalName: { type: String, default: '' },
};

const doctorSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      ref: 'User',
    },
    // ── Section B — Medical Qualifications ────────────────────────────────
    qualification: {
      type: String,
      default: '', // MBBS, MD, MS, DNB, etc.
    },
    medicalCollege: {
      type: String,
      default: '',
    },
    graduationYear: {
      type: Number,
      default: null,
    },
    councilRegistrationNumber: {
      type: String,
      default: '',
    },
    issuingCouncil: {
      type: String,
      default: '', // e.g. State Medical Council, National Medical Commission
    },

    // ── Section C — Professional Details ──────────────────────────────────
    specialization: {
      type: String,
      required: true,
      default: 'General Medicine',
    },
    experience: {
      type: Number,
      required: true,
      default: 1,
    },
    currentHospital: {
      type: String,
      default: '',
    },
    consultationFee: {
      type: Number,
      required: true,
      default: 500,
    },
    consultationType: {
      type: String,
      enum: ['in-person', 'online', 'both'],
      default: 'both',
    },
    emergencyDuty: {
      type: Boolean,
      default: false, // Whether the doctor is enrolled in emergency duty
    },
    isEmergencyActive: {
      type: Boolean,
      default: false, // Whether the doctor is actively on-duty and online for live emergency video calls
    },
    emergencyFee: {
      type: Number,
      default: 499, // Emergency consultation fee
    },

    // ── Patient ratings (aggregated by reviewController) ───────────────
    ratingAverage: {
      type: Number,
      default: 0, // rounded to 1 decimal
    },
    reviewCount: {
      type: Number,
      default: 0,
    },
    languages: {
      type: [String],
      default: ['English'],
    },
    about: {
      type: String,
      default: '',
    },

    // ── Section D — Practice and Clinic Details ───────────────────────────
    clinicName: {
      type: String,
      default: '',
    },
    clinicAddress: {
      type: String,
      default: '',
    },
    clinicCity: {
      type: String,
      default: '',
    },
    clinicState: {
      type: String,
      default: '',
    },
    clinicContact: {
      type: String,
      default: '',
    },
    availableDays: {
      type: [String],
      default: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    },
    availableTiming: {
      start: { type: String, default: '09:00' },
      end:   { type: String, default: '17:00' },
    },
    slotDuration: {
      type: Number,
      default: 30, // minutes per appointment slot
      min: 10,
      max: 120,
    },
    unavailableDates: {
      type: [String], // YYYY-MM-DD strings for blocked dates
      default: [],
    },

    // ── Section E — Verification Documents & KYC ──────────────────────────
    verificationStatus: {
      type: String,
      enum: ['pending', 'approved', 'rejected'],
      default: 'pending',
    },
    verified: {
      type: Boolean,
      default: false,
    },
    licenseNumber: {
      type: String,
      default: '',
    },
    hospitalAffiliation: {
      type: String,
      default: '',
    },
    verificationNote: {
      type: String,
      default: '',
    },
    appliedAt: {
      type: Date,
      default: Date.now,
    },
    reviewedAt: {
      type: Date,
    },
    documents: {
      registrationCertificate: documentSlot, // Medical Registration Certificate (Required)
      degreeCertificate:       documentSlot, // Medical Degree Certificate (Required)
      governmentId:            documentSlot, // Government-issued ID Proof
      specialistCertificate:   documentSlot, // Specialist Qualification Certificate
      licenseDocument:         documentSlot, // Backward compatibility alias
      medicalDegree:           documentSlot, // Backward compatibility alias
    },
  },
  {
    timestamps: true,
  }
);

const Doctor = mongoose.model('Doctor', doctorSchema);
export default Doctor;
