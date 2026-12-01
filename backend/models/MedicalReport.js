import mongoose from 'mongoose';

const fileSlot = {
  url: { type: String, default: '' },
  publicId: { type: String, default: '' },
  originalName: { type: String, default: '' },
  mimetype: { type: String, default: '' },
  // Base64 payload is kept only long enough to send to the AI provider,
  // then cleared by the controller so the DB stays small.
  dataBase64: { type: String, default: '', select: false },
};

const medicalReportSchema = new mongoose.Schema(
  {
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      ref: 'User',
    },

    // ── Report identity ────────────────────────────────────────────────
    title: {
      type: String,
      required: true,
      trim: true,
    },
    reportType: {
      type: String,
      enum: [
        'blood-test',
        'x-ray',
        'mri-ct-scan',
        'ecg-ekg',
        'ultrasound',
        'prescription-photo',
        'discharge-summary',
        'vaccination-record',
        'other',
      ],
      default: 'other',
    },
    reportDate: {
      type: String, // YYYY-MM-DD the report was issued
      default: '',
    },
    labName: {
      type: String,
      default: '',
    },
    notes: {
      type: String, // Free-text context the patient adds ("myBP is high since...")
      default: '',
    },

    // ── Uploaded file ──────────────────────────────────────────────────
    file: {
      type: fileSlot,
      required: true,
    },

    // ── AI analysis result ─────────────────────────────────────────────
    analysisStatus: {
      type: String,
      enum: ['pending', 'analyzing', 'completed', 'failed'],
      default: 'pending',
    },
    analysisSource: {
      type: String, // 'gemini' | 'freellm' | 'rule-engine'
      default: '',
    },
    aiSummary: {
      type: String,
      default: '',
    },
    aiFindings: {
      type: [String],
      default: [],
    },
    aiPrecautions: {
      type: [String],
      default: [],
    },
    aiAdvice: {
      type: String,
      default: '',
    },
    recommendedSpecialty: {
      type: String,
      default: '',
    },
    urgency: {
      type: String,
      enum: ['low', 'moderate', 'high', 'emergency', ''],
      default: '',
    },
    abnormalMarkers: {
      type: [
        {
          marker: { type: String, default: '' },
          value: { type: String, default: '' },
          normalRange: { type: String, default: '' },
          status: {
            type: String,
            enum: ['normal', 'borderline', 'abnormal', 'critical', ''],
            default: '',
          },
        },
      ],
      default: [],
    },
    analysisError: {
      type: String,
      default: '',
    },
    analyzedAt: {
      type: Date,
      default: null,
    },

    // ── Doctor visibility ──────────────────────────────────────────────
    sharedWithDoctorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doctor',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

medicalReportSchema.index({ patientId: 1, createdAt: -1 });
medicalReportSchema.index({ analysisStatus: 1 });

const MedicalReport = mongoose.model('MedicalReport', medicalReportSchema);
export default MedicalReport;
