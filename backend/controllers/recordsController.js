import Appointment from '../models/Appointment.js';
import EmergencyCall from '../models/EmergencyCall.js';
import MedicalReport from '../models/MedicalReport.js';
import Medicine from '../models/Medicine.js';
import Review from '../models/Review.js';
import Doctor from '../models/Doctor.js';

/**
 * Patient health record: a single chronological timeline combining every
 * consultation, prescription and uploaded report in one view.
 */
export const getPatientHealthRecord = async (req, res) => {
  try {
    const patientId = req.params.patientId || req.user._id;

    // Patients can only read their own record; doctors can read a patient's
    // record if they have a consultation with them.
    if (String(patientId) !== String(req.user._id)) {
      if (req.user.role !== 'doctor') return res.status(403).json({ message: 'Not authorised.' });
      const doctor = await Doctor.findOne({ userId: req.user._id }).select('_id').lean();
      const hasConsultation =
        (await Appointment.findOne({ doctorId: doctor?._id, userId: patientId }).lean()) ||
        (await EmergencyCall.findOne({ doctorId: doctor?._id, patientId }).lean());
      if (!hasConsultation) return res.status(403).json({ message: 'Not authorised.' });
    }

    const [appointments, emergencyCalls, reports, activeMedicines] = await Promise.all([
      Appointment.find({ userId: patientId })
        .populate({ path: 'doctorId', populate: { path: 'userId', select: 'name profilePhoto' } })
        .sort({ date: -1, time: -1 })
        .lean(),

      EmergencyCall.find({ patientId })
        .populate({ path: 'doctorId', populate: { path: 'userId', select: 'name profilePhoto' } })
        .sort({ createdAt: -1 })
        .lean(),

      MedicalReport.find({ patientId })
        .select('-file.dataBase64')
        .sort({ createdAt: -1 })
        .lean(),

      Medicine.find({ userId: patientId }).lean(),
    ]);

    const timeline = [];

    for (const appt of appointments) {
      timeline.push({
        kind: 'appointment',
        id: appt._id,
        date: appt.date ? new Date(`${appt.date}T${appt.time || '00:00'}`) : appt.createdAt,
        title: `Appointment with Dr. ${appt.doctorId?.userId?.name || 'Doctor'}`,
        subtitle: appt.doctorId?.specialization || 'General Medicine',
        status: appt.status,
        paymentStatus: appt.paymentStatus,
        details: {
          date: appt.date,
          time: appt.time,
          reason: appt.reason,
          prescription: appt.prescription,
          medicines: appt.medicines || [],
          reviewed: appt.reviewed,
        },
      });
    }

    for (const call of emergencyCalls) {
      timeline.push({
        kind: 'emergency',
        id: call._id,
        date: call.createdAt,
        title: `Emergency consultation with Dr. ${call.doctorId?.userId?.name || 'Emergency Doctor'}`,
        subtitle: call.doctorId?.specialization || 'Emergency & Critical Care',
        status: call.status,
        paymentStatus: call.paymentStatus,
        details: {
          symptoms: call.symptoms,
          triageUrgency: call.triageUrgency,
          connectedDuration: call.connectedDurationSeconds || 0,
          doctorNotes: call.doctorNotes,
          prescription: call.prescription,
          feeWaived: call.feeWaived,
          waiverReason: call.waiverReason,
          reviewed: call.reviewedByPatient,
        },
      });
    }

    for (const report of reports) {
      timeline.push({
        kind: 'report',
        id: report._id,
        date: report.reportDate ? new Date(report.reportDate) : report.createdAt,
        title: report.title,
        subtitle: report.recommendedSpecialty || report.reportType,
        status: report.analysisStatus,
        details: {
          reportType: report.reportType,
          labName: report.labName,
          fileUrl: report.file?.url,
          summary: report.aiSummary,
          precautions: report.aiPrecautions,
          findings: report.aiFindings,
          abnormalMarkers: report.abnormalMarkers,
          urgency: report.urgency,
          advice: report.aiAdvice,
          analysisSource: report.analysisSource,
        },
      });
    }

    timeline.sort((a, b) => new Date(b.date) - new Date(a.date));

    res.json({
      timeline,
      activeMedicines,
      totals: {
        appointments: appointments.length,
        completedAppointments: appointments.filter((a) => a.status === 'completed').length,
        emergencyCalls: emergencyCalls.length,
        prescriptions:
          appointments.filter((a) => (a.medicines?.length || a.prescription)).length +
          emergencyCalls.filter((c) => c.prescription?.issuedAt).length,
        reports: reports.length,
        pendingDues: emergencyCalls.filter((c) => c.paymentStatus === 'unpaid').length,
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Doctor view of a single patient's record (for consultation context).
 */
export const getPatientRecordForDoctor = async (req, res) => {
  try {
    const doctor = await Doctor.findOne({ userId: req.user._id }).select('_id').lean();
    if (!doctor) return res.status(404).json({ message: 'Doctor profile not found.' });

    const patientId = req.params.patientId;

    const sharedAppointment = await Appointment.findOne({ doctorId: doctor._id, userId: patientId }).lean();
    const sharedEmergency = await EmergencyCall.findOne({ doctorId: doctor._id, patientId }).lean();
    if (!sharedAppointment && !sharedEmergency) {
      return res.status(403).json({ message: 'You have no consultation record with this patient.' });
    }

    const [appointments, emergencies, reports] = await Promise.all([
      Appointment.find({ userId: patientId })
        .select('date time status reason prescription medicines')
        .sort({ date: -1 })
        .limit(20)
        .lean(),
      EmergencyCall.find({ patientId })
        .select('createdAt symptoms status prescription doctorNotes connectedDurationSeconds')
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
      MedicalReport.find({ patientId })
        .select('title reportType aiSummary recommendedSpecialty urgency createdAt')
        .sort({ createdAt: -1 })
        .limit(20)
        .lean(),
    ]);

    res.json({ appointments, emergencies, reports });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Ratings summary for the doctor's own dashboard.
 */
export const getDoctorRatingSummary = async (req, res) => {
  try {
    const doctor = await Doctor.findOne({ userId: req.user._id }).select('ratingAverage reviewCount').lean();
    if (!doctor) return res.status(404).json({ message: 'Doctor profile not found.' });

    const breakdown = await Review.aggregate([
      { $match: { doctorId: doctor._id } },
      {
        $group: {
          _id: '$rating',
          count: { $sum: 1 },
        },
      },
    ]);

    res.json({
      ratingAverage: doctor.ratingAverage || 0,
      reviewCount: doctor.reviewCount || 0,
      breakdown: [5, 4, 3, 2, 1].map((star) => ({
        star,
        count: breakdown.find((b) => b._id === star)?.count || 0,
      })),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
