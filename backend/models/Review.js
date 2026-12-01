import mongoose from 'mongoose';

const reviewSchema = new mongoose.Schema(
  {
    doctorId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      ref: 'Doctor',
    },
    patientId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      ref: 'User',
    },

    // What the review is attached to (a completed appointment or emergency call)
    appointmentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      default: null,
    },
    emergencyCallId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'EmergencyCall',
      default: null,
    },

    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5,
    },
    comment: {
      type: String,
      default: '',
      maxlength: 600,
    },

    // Sub-scores so the doctor gets useful feedback
    communicationRating: { type: Number, min: 1, max: 5, default: null },
    punctualityRating: { type: Number, min: 1, max: 5, default: null },
  },
  {
    timestamps: true,
  }
);

// One review per consultation, and fast per-doctor listing
reviewSchema.index({ doctorId: 1, createdAt: -1 });
reviewSchema.index({ doctorId: 1, appointmentId: 1 }, { unique: true, sparse: true });
reviewSchema.index({ doctorId: 1, emergencyCallId: 1 }, { unique: true, sparse: true });
reviewSchema.index({ patientId: 1 });

const Review = mongoose.model('Review', reviewSchema);
export default Review;
