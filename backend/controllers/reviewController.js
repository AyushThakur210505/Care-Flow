import Review from '../models/Review.js';
import Doctor from '../models/Doctor.js';
import Appointment from '../models/Appointment.js';
import EmergencyCall from '../models/EmergencyCall.js';

/**
 * Recompute a doctor's aggregate rating from all their reviews.
 */
async function recomputeDoctorRating(doctorId) {
  const aggregate = await Review.aggregate([
    { $match: { doctorId: doctorId } },
    {
      $group: {
        _id: null,
        average: { $avg: '$rating' },
        count: { $sum: 1 },
      },
    },
  ]);

  const result = aggregate[0];
  await Doctor.updateOne(
    { _id: doctorId },
    {
      ratingAverage: result ? Math.round(result.average * 10) / 10 : 0,
      reviewCount: result ? result.count : 0,
    }
  );

  return {
    ratingAverage: result ? Math.round(result.average * 10) / 10 : 0,
    reviewCount: result ? result.count : 0,
  };
}

// @desc    Submit a review for a completed appointment or emergency call
// @route   POST /api/reviews
// @access  Private/Patient
export const createReview = async (req, res) => {
  try {
    const { doctorId, appointmentId, emergencyCallId, rating, comment, communicationRating, punctualityRating } = req.body;

    const numericRating = Number(rating);
    if (!doctorId || !Number.isFinite(numericRating) || numericRating < 1 || numericRating > 5) {
      return res.status(400).json({ message: 'A doctorId and a rating from 1 to 5 are required.' });
    }

    if (!appointmentId && !emergencyCallId) {
      return res.status(400).json({ message: 'Review must reference a completed appointment or emergency consultation.' });
    }

    const doctor = await Doctor.findById(doctorId);
    if (!doctor) return res.status(404).json({ message: 'Doctor not found.' });

    // ── Verify the patient actually had a finished consultation ──────────
    let consultation = null;
    let consultationLabel = '';

    if (appointmentId) {
      consultation = await Appointment.findById(appointmentId);
      if (!consultation) return res.status(404).json({ message: 'Appointment not found.' });
      if (String(consultation.userId) !== String(req.user._id)) {
        return res.status(403).json({ message: 'You can only review your own appointments.' });
      }
      if (String(consultation.doctorId) !== String(doctorId)) {
        return res.status(400).json({ message: 'This appointment is not with the selected doctor.' });
      }
      if (consultation.status !== 'completed') {
        return res.status(400).json({ message: 'You can review a doctor only after the consultation is completed.' });
      }
      consultationLabel = `appointment on ${consultation.date}`;
    } else {
      consultation = await EmergencyCall.findById(emergencyCallId);
      if (!consultation) return res.status(404).json({ message: 'Emergency consultation not found.' });
      if (String(consultation.patientId) !== String(req.user._id)) {
        return res.status(403).json({ message: 'You can only review your own consultations.' });
      }
      if (String(consultation.doctorId) !== String(doctorId)) {
        return res.status(400).json({ message: 'This consultation was not handled by the selected doctor.' });
      }
      if (consultation.status !== 'completed') {
        return res.status(400).json({ message: 'You can review a doctor only after the emergency call is completed.' });
      }
      consultationLabel = 'emergency consultation';
    }

    // ── One review per consultation ─────────────────────────────────────
    const existing = await Review.findOne({
      doctorId,
      patientId: req.user._id,
      ...(appointmentId ? { appointmentId } : { emergencyCallId }),
    });
    if (existing) {
      return res.status(409).json({ message: 'You have already reviewed this consultation.' });
    }

    const clamp = (value) => {
      const n = Number(value);
      return Number.isFinite(n) && n >= 1 && n <= 5 ? Math.round(n) : null;
    };

    const review = await Review.create({
      doctorId,
      patientId: req.user._id,
      appointmentId: appointmentId || null,
      emergencyCallId: emergencyCallId || null,
      rating: Math.round(numericRating),
      comment: (comment || '').trim().slice(0, 600),
      communicationRating: clamp(communicationRating),
      punctualityRating: clamp(punctualityRating),
    });

    // Mark the consultation as reviewed so the UI stops prompting
    if (appointmentId) {
      await Appointment.updateOne({ _id: appointmentId }, { reviewed: true });
    } else {
      await EmergencyCall.updateOne({ _id: emergencyCallId }, { reviewedByPatient: true });
    }

    const totals = await recomputeDoctorRating(doctorId);

    res.status(201).json({
      success: true,
      review,
      doctorRating: totals,
      message: `Thank you for reviewing Dr. ${doctor.userId?.name || 'Doctor'}'s ${consultationLabel}.`,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    List reviews for a doctor (public directory data)
// @route   GET /api/reviews/doctor/:doctorId
// @access  Public
export const getDoctorReviews = async (req, res) => {
  try {
    const { doctorId } = req.params;

    const reviews = await Review.find({ doctorId })
      .sort({ createdAt: -1 })
      .limit(30)
      .populate('patientId', 'name profilePhoto')
      .lean();

    const doctor = await Doctor.findById(doctorId).select('ratingAverage reviewCount specialization').lean();

    res.json({
      ratingAverage: doctor?.ratingAverage || 0,
      reviewCount: doctor?.reviewCount || 0,
      reviews: reviews.map((r) => ({
        _id: r._id,
        patientName: r.patientId?.name || 'CareFlow Patient',
        profilePhoto: r.patientId?.profilePhoto || '',
        rating: r.rating,
        comment: r.comment,
        communicationRating: r.communicationRating,
        punctualityRating: r.punctualityRating,
        date: r.createdAt,
      })),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Consultations the patient is eligible to review
// @route   GET /api/reviews/reviewable
// @access  Private/Patient
export const getReviewableConsultations = async (req, res) => {
  try {
    const appointments = await Appointment.find({
      userId: req.user._id,
      status: 'completed',
      reviewed: { $ne: true },
    })
      .populate({ path: 'doctorId', populate: { path: 'userId', select: 'name' } })
      .sort({ date: -1 })
      .lean();

    const emergencyCalls = await EmergencyCall.find({
      patientId: req.user._id,
      status: 'completed',
      reviewedByPatient: { $ne: true },
    })
      .populate({ path: 'doctorId', populate: { path: 'userId', select: 'name' } })
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      appointments: appointments.map((a) => ({
        type: 'appointment',
        _id: a._id,
        doctorId: a.doctorId?._id,
        doctorName: a.doctorId?.userId?.name ? `Dr. ${a.doctorId.userId.name}` : 'Doctor',
        specialization: a.doctorId?.specialization || '',
        date: a.date,
        time: a.time,
      })),
      emergencyCalls: emergencyCalls.map((c) => ({
        type: 'emergency',
        _id: c._id,
        doctorId: c.doctorId?._id,
        doctorName: c.doctorId?.userId?.name ? `Dr. ${c.doctorId.userId.name}` : 'Emergency Doctor',
        specialization: c.doctorId?.specialization || '',
        date: new Date(c.createdAt).toISOString().slice(0, 10),
      })),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Doctor's own review summary
// @route   GET /api/reviews/my-reviews
// @access  Private/Doctor
export const getMyReviews = async (req, res) => {
  try {
    const doctor = await Doctor.findOne({ userId: req.user._id });
    if (!doctor) return res.status(404).json({ message: 'Doctor profile not found.' });

    const reviews = await Review.find({ doctorId: doctor._id })
      .sort({ createdAt: -1 })
      .limit(50)
      .populate('patientId', 'name')
      .lean();

    res.json({
      ratingAverage: doctor.ratingAverage || 0,
      reviewCount: doctor.reviewCount || 0,
      reviews: reviews.map((r) => ({
        _id: r._id,
        patientName: r.patientId?.name || 'Patient',
        rating: r.rating,
        comment: r.comment,
        communicationRating: r.communicationRating,
        punctualityRating: r.punctualityRating,
        date: r.createdAt,
      })),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
