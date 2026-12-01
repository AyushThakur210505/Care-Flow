import EmergencyCall from '../models/EmergencyCall.js';
import Doctor from '../models/Doctor.js';
import User from '../models/User.js';
import { sendEmergencyCallReceiptEmail, sendEmergencyPrescriptionEmail } from '../utils/emailService.js';
import { isUserOnline, getIO } from '../config/socket.js';
import { getIceServers, fetchDynamicIceServers, getIceMeta } from '../config/iceConfig.js';
import { combineWithAiUrgency } from '../utils/urgencyScoring.js';
import { callFreeLlmApi, callGeminiApi } from './aiController.js';

// Calls that were never answered are auto-cancelled after this many minutes
const UNANSWERED_TTL_MS = 2 * 60 * 1000;

// Queued emergency requests are dropped if nobody frees up within this window
const QUEUE_TTL_MS = 15 * 60 * 1000;

// Minimum connected (two-way) call duration before any fee applies
const MIN_CHARGEABLE_SECONDS = 60;

// Doctor may waive a fee up to this many hours after the call ends
const WAIVER_WINDOW_MS = 24 * 60 * 60 * 1000;

// Safety ceiling: a connected call older than this is treated as abandoned
// (e.g. the browser was closed without a clean end) and auto-completed so it
// stops blocking doctors and stops re-popping the incoming-call modal.
const ACTIVE_CALL_MAX_MS = 60 * 60 * 1000;

const formatDuration = (secs) => `${Math.floor(secs / 60)}m ${secs % 60}s`;
const extractId = (ref) => String(ref?._id || ref || '');

const DUTY_FILTER = {
  verificationStatus: 'approved',
  emergencyDuty: true,
  isEmergencyActive: true,
};

// DoctorIds that are currently occupied by a live (or ringing) call.
// 'connected' calls count for their whole lifetime (capped by the stale-call
// sweep below); 'calling' calls only while they are still ringing.
const getBusyDoctorIds = async () => {
  const liveCalls = await EmergencyCall.find({
    $or: [
      { status: 'connected' },
      { status: 'calling', createdAt: { $gte: new Date(Date.now() - UNANSWERED_TTL_MS) } },
    ],
  }).select('doctorId').lean();

  return liveCalls.map((c) => String(c.doctorId));
};

// Cancel stale unanswered requests and drop expired queue entries
const cancelStaleCalls = async () => {
  const now = Date.now();

  await EmergencyCall.updateMany(
    {
      status: 'calling',
      createdAt: { $lt: new Date(now - UNANSWERED_TTL_MS) },
    },
    {
      status: 'cancelled',
      endTime: new Date(),
      connectedDurationSeconds: 0,
      paymentStatus: 'waived',
      feeWaived: true,
      waiverReason: 'Call was not answered in time — no fee charged',
    }
  );

  await EmergencyCall.updateMany(
    {
      status: 'queued',
      createdAt: { $lt: new Date(now - QUEUE_TTL_MS) },
    },
    {
      status: 'cancelled',
      endTime: new Date(),
      paymentStatus: 'waived',
      feeWaived: true,
      waiverReason: 'No emergency doctor became available within the queue window — no fee charged. Please dial 108 / 112 if still critical.',
    }
  );

  // Safety net: connected calls that ran past the ceiling (browser closed
  // without a clean end, network dropped, etc.) are completed so they stop
  // blocking doctors and stop resurrecting the incoming-call popup.
  const orphaned = await EmergencyCall.find({
    status: 'connected',
    createdAt: { $lt: new Date(now - ACTIVE_CALL_MAX_MS) },
  }).lean();

  if (orphaned.length > 0) {
    const io = getIO();
    for (const call of orphaned) {
      const endTime = new Date(call.connectedAt || call.startTime || call.createdAt);
      const connectedSeconds = Math.max(
        0,
        Math.round((endTime - new Date(call.connectedAt || call.startTime || call.createdAt)) / 1000)
      );
      await EmergencyCall.updateOne(
        { _id: call._id, status: 'connected' },
        {
          status: 'completed',
          endTime,
          durationSeconds: connectedSeconds,
          connectedDurationSeconds: connectedSeconds,
          connectionQuality: 'dropped',
          paymentStatus: 'waived',
          feeWaived: true,
          waiverReason: 'Connection dropped — call auto-closed, no consultation fee charged',
        }
      );
      // Make sure both dashboards close their call UI for this session
      if (io) {
        const payload = { callId: String(call._id), reason: 'dropped' };
        io.to(`user:${String(call.patientId)}`).emit('call:ended', payload);
        const doc = await Doctor.findById(call.doctorId).select('userId').lean();
        const docUserId = String(doc?.userId?._id || doc?.userId || '');
        if (docUserId) io.to(`user:${docUserId}`).emit('call:ended', payload);
      }
    }
  }
};

const findUnpaidDue = (patientId) =>
  EmergencyCall.findOne({
    patientId,
    paymentStatus: 'unpaid',
    status: 'completed',
  })
    .sort({ createdAt: -1 })
    .populate({
      path: 'doctorId',
      populate: { path: 'userId', select: 'name email profilePhoto' },
    });

// Rank a queued call among all queued calls (1 = next to be connected)
const computeQueuePosition = async (call) => {
  if (call.status !== 'queued') return null;

  const ahead = await EmergencyCall.countDocuments({
    status: 'queued',
    _id: { $ne: call._id },
    $or: [
      { priorityScore: { $gt: call.priorityScore } },
      { priorityScore: call.priorityScore, createdAt: { $lt: call.createdAt } },
    ],
  });

  return ahead + 1;
};

/**
 * Try to hand queued emergency requests to free on-duty doctors.
 * Called after every accept / end / reject and whenever a doctor toggles
 * their live duty status, so a freed doctor is filled immediately.
 */
export const assignQueuedCalls = async () => {
  const io = getIO();
  if (!io) return 0;

  await cancelStaleCalls();

  const busyIds = await getBusyDoctorIds();
  const freeDoctors = (await Doctor.find(DUTY_FILTER).populate('userId', 'name profilePhoto').lean()).filter(
    (doc) => !busyIds.includes(String(doc._id))
  );

  if (freeDoctors.length === 0) return 0;

  // Highest priority first, oldest request first inside the same priority
  const queued = await EmergencyCall.find({ status: 'queued' })
    .sort({ priorityScore: -1, createdAt: 1 })
    .lean();

  let assigned = 0;

  for (const call of queued) {
    if (freeDoctors.length === 0) break;

    // Never hand a call back to a doctor who already declined it
    const declined = new Set((call.declinedBy || []).map(String));
    const eligible = (d) => !declined.has(String(d._id));

    // Prefer an eligible doctor whose dashboard is actually connected online
    let doctorIndex = freeDoctors.findIndex(
      (d) => eligible(d) && d.userId && isUserOnline(String(d.userId._id || d.userId))
    );
    if (doctorIndex < 0) doctorIndex = freeDoctors.findIndex(eligible);
    if (doctorIndex < 0) continue; // every free on-duty doctor already declined this call

    const doctor = freeDoctors.splice(doctorIndex, 1)[0];

    const doctorUserId = String(doctor.userId?._id || doctor.userId || '');

    await EmergencyCall.updateOne(
      { _id: call._id, status: 'queued' },
      {
        status: 'calling',
        doctorId: doctor._id,
        assignedAt: new Date(),
        startTime: new Date(),
        queuePosition: null,
      }
    );

    // Tell the waiting patient that a doctor picked them up
    io.to(`user:${String(call.patientId)}`).emit('call:assigned', {
      callId: String(call._id),
      doctor: {
        _id: doctor._id,
        userId: doctorUserId,
        name: `Dr. ${doctor.userId?.name || 'Emergency Specialist'}`,
        specialization: doctor.specialization || 'Emergency & Critical Care',
        hospital: doctor.currentHospital || doctor.clinicName || 'CareFlow Emergency Trauma Unit',
        profilePhoto: doctor.userId?.profilePhoto || '',
      },
      emergencyFee: call.emergencyFee || doctor.emergencyFee || 499,
    });

    // Ring the doctor
    if (doctorUserId) {
      const patientUser = await User.findById(call.patientId).select('name email phone profilePhoto').lean();
      io.to(`user:${doctorUserId}`).emit('emergency:incoming', {
        callId: String(call._id),
        patient: {
          _id: patientUser?._id,
          name: patientUser?.name || 'Patient in Emergency',
          email: patientUser?.email || '',
          phone: patientUser?.phone || '',
          profilePhoto: patientUser?.profilePhoto || '',
        },
        symptoms: call.symptoms,
        triageUrgency: call.triageUrgency,
        fromQueue: true,
      });
    }

    assigned += 1;
  }

  return assigned;
};

// @desc    WebRTC ICE server configuration for the browser
// @route   GET /api/emergency/ice-servers
// @access  Private
export const getIceServerConfig = async (req, res) => {
  try {
    const servers = await fetchDynamicIceServers();
    const meta = getIceMeta();
    res.json({
      iceServers: servers,
      iceSource: meta.source,
      iceError: meta.error,
      configured: meta.source === 'metered' || meta.source === 'custom_turn',
      note:
        meta.source === 'metered'
          ? 'Using Metered dynamic TURN credentials.'
          : meta.source === 'custom_turn'
          ? 'Using your configured TURN server.'
          : `Using fallback STUN/OpenRelay (${meta.error || 'no TURN env set'}).`,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Lightweight real-time health check (used by the Diagnostics panel)
// @route   GET /api/emergency/diagnostics
// @access  Private
export const getEmergencyDiagnostics = async (req, res) => {
  try {
    const io = getIO();
    const activeCalls = await EmergencyCall.countDocuments({ status: { $in: ['calling', 'connected', 'queued'] } });
    const queuedCount = await EmergencyCall.countDocuments({ status: 'queued' });
    const dutyDoctors = await Doctor.countDocuments(DUTY_FILTER);
    const iceServers = await fetchDynamicIceServers();
    const meta = getIceMeta();

    res.json({
      restApiLive: true,
      socketLayerLive: Boolean(io),
      activeCalls,
      queuedCalls: queuedCount,
      doctorsOnDuty: dutyDoctors,
      iceSource: meta.source,
      iceError: meta.error,
      iceServers: iceServers.map((s) => ({ urls: s.urls, secured: Boolean(s.username) })),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Check patient emergency status and unpaid dues
// @route   GET /api/emergency/patient-status
// @access  Private/Patient
export const getPatientEmergencyStatus = async (req, res) => {
  try {
    await cancelStaleCalls();

    const unpaidCall = await findUnpaidDue(req.user._id);

    if (unpaidCall) {
      return res.json({
        hasDue: true,
        dueAmount: unpaidCall.emergencyFee || 499,
        dueCall: {
          _id: unpaidCall._id,
          doctorName: unpaidCall.doctorId?.userId?.name || 'Emergency Specialist',
          specialization: unpaidCall.doctorId?.specialization || 'Emergency Medicine',
          date: unpaidCall.createdAt ? new Date(unpaidCall.createdAt).toLocaleDateString('en-IN') : 'Recent',
          durationSeconds: unpaidCall.connectedDurationSeconds || unpaidCall.durationSeconds || 0,
          emergencyFee: unpaidCall.emergencyFee || 499,
          razorpayOrderId: unpaidCall.razorpayOrderId || null,
        },
      });
    }

    res.json({ hasDue: false, dueAmount: 0, dueCall: null });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    List active on-duty emergency doctors
// @route   GET /api/emergency/active-doctors
// @access  Public / Private
export const getActiveEmergencyDoctors = async (req, res) => {
  try {
    await cancelStaleCalls();

    const activeDoctors = await Doctor.find(DUTY_FILTER).populate('userId', 'name email profilePhoto');
    const busyDoctorIds = await getBusyDoctorIds();
    const availableDoctors = activeDoctors.filter((doc) => !busyDoctorIds.some((id) => String(id) === String(doc._id)));

    res.json({
      available: availableDoctors.length > 0,
      anyOnDuty: activeDoctors.length > 0,
      count: availableDoctors.length,
      doctors: availableDoctors.map((doc) => ({
        _id: doc._id,
        name: doc.userId?.name ? `Dr. ${doc.userId.name}` : 'Doctor',
        specialization: doc.specialization,
        experience: doc.experience,
        emergencyFee: doc.emergencyFee || 499,
        hospital: doc.currentHospital || doc.clinicName || 'CareFlow Emergency Care Unit',
        profilePhoto: doc.userId?.profilePhoto || '',
        onlineNow: doc.userId ? isUserOnline(doc.userId._id) : false,
      })),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Start an emergency video call session (or join the priority queue)
// @route   POST /api/emergency/start-call
// @access  Private/Patient
export const startEmergencyCall = async (req, res) => {
  try {
    await cancelStaleCalls();

    // 1. Guard: check if patient has outstanding unpaid emergency due
    const unpaidCall = await findUnpaidDue(req.user._id);

    if (unpaidCall) {
      return res.status(402).json({
        message: `You have an unpaid emergency consultation fee of ₹${unpaidCall.emergencyFee || 499}. Please clear this due before initiating a new emergency call.`,
        hasDue: true,
        dueAmount: unpaidCall.emergencyFee || 499,
        dueCallId: unpaidCall._id,
      });
    }

    const symptoms = req.body.symptoms || 'Acute emergency medical consultation';

    // 2. AI-assisted urgency scoring (falls back to deterministic keywords)
    let triageUrgency = '';
    if (req.body.symptoms?.trim()) {
      try {
        let aiTriage = await callFreeLlmApi(req.body.symptoms);
        if (!aiTriage) aiTriage = await callGeminiApi(req.body.symptoms);
        triageUrgency = aiTriage?.urgency || '';
      } catch {
        triageUrgency = '';
      }
    }
    const scored = combineWithAiUrgency(symptoms, triageUrgency);

    // 3. Find a doctor enrolled AND actively on duty, not already on a call
    const busyDoctorIds = await getBusyDoctorIds();
    let doctor = null;

    if (req.body.doctorId) {
      const chosen = await Doctor.findOne({ _id: req.body.doctorId, ...DUTY_FILTER }).populate('userId', 'name email profilePhoto');
      if (chosen && !busyDoctorIds.includes(String(chosen._id))) {
        doctor = chosen;
      }
    }

    if (!doctor) {
      const candidates = (await Doctor.find(DUTY_FILTER).populate('userId', 'name email profilePhoto')).filter(
        (doc) => doc.userId && !busyDoctorIds.includes(String(doc._id))
      );
      doctor = candidates.find((doc) => isUserOnline(doc.userId._id)) || candidates[0] || null;
    }

    // 4. No doctor at all on duty -> refuse and point to national emergency lines
    const anyOnDuty = await Doctor.countDocuments(DUTY_FILTER);
    if (anyOnDuty === 0) {
      return res.status(503).json({
        message: 'No emergency doctors are currently on duty. If this is a life-threatening emergency, please dial 108 (Ambulance), 102, or 112 immediately.',
      });
    }

    const fee = doctor?.emergencyFee || 499;

    // Close any lingering unanswered/queued calls from this patient so a
    // retry or refresh cannot leave multiple phantom calls ringing doctors.
    const priorCalls = await EmergencyCall.find({
      patientId: req.user._id,
      status: { $in: ['calling', 'queued'] },
    })
      .populate('doctorId', 'userId')
      .lean();

    if (priorCalls.length > 0) {
      await EmergencyCall.updateMany(
        { _id: { $in: priorCalls.map((c) => c._id) }, status: { $in: ['calling', 'queued'] } },
        {
          status: 'cancelled',
          endTime: new Date(),
          connectedDurationSeconds: 0,
          paymentStatus: 'waived',
          feeWaived: true,
          waiverReason: 'Superseded by a new emergency request — no fee charged',
        }
      );
      const io = getIO();
      if (io) {
        for (const prev of priorCalls) {
          const prevDocUserId = extractId(prev.doctorId?.userId);
          if (prevDocUserId) {
            io.to(`user:${prevDocUserId}`).emit('call:ended', {
              callId: String(prev._id),
              reason: 'superseded',
            });
          }
        }
      }
    }

    const call = await EmergencyCall.create({
      patientId: req.user._id,
      doctorId: doctor?._id || null,
      status: doctor ? 'calling' : 'queued',
      startTime: doctor ? new Date() : null,
      queuedAt: doctor ? null : new Date(),
      emergencyFee: fee,
      minChargeableSeconds: MIN_CHARGEABLE_SECONDS,
      paymentStatus: 'unpaid',
      symptoms,
      triageUrgency: scored.urgency,
      priorityScore: scored.score,
      triageSummary: scored.redFlags.length
        ? `Red flags detected: ${scored.redFlags.slice(0, 4).join(', ')}`
        : '',
    });

    // 5. Queued path: report position instead of ringing a doctor
    if (!doctor) {
      const queuePosition = await computeQueuePosition(call);
      call.queuePosition = queuePosition;
      await call.save();

      return res.status(202).json({
        callId: call._id,
        status: 'queued',
        queuePosition,
        triageUrgency: scored.urgency,
        priorityScore: scored.score,
        emergencyFee: fee,
        message: `All on-duty emergency doctors are currently assisting other patients. You are #${queuePosition} in the priority queue and will be connected automatically as soon as a doctor frees up.`,
      });
    }

    // 6. Ring the doctor through Socket.io
    const io = getIO();
    const doctorUserId = String(doctor.userId?._id || doctor.userId || '');
    if (io && doctorUserId) {
      io.to(`user:${doctorUserId}`).emit('emergency:incoming', {
        callId: String(call._id),
        patient: {
          _id: req.user._id,
          name: req.user.name || 'Patient in Emergency',
          email: req.user.email || '',
          phone: req.user.phone || '',
          profilePhoto: req.user.profilePhoto || '',
        },
        symptoms: call.symptoms,
        triageUrgency: scored.urgency,
      });
    }

    res.status(201).json({
      callId: call._id,
      doctor: {
        _id: doctor._id,
        userId: doctorUserId,
        name: `Dr. ${doctor.userId?.name || 'Emergency Specialist'}`,
        specialization: doctor.specialization || 'Emergency & Critical Care',
        hospital: doctor.currentHospital || doctor.clinicName || 'CareFlow Emergency Trauma Unit',
        profilePhoto: doctor.userId?.profilePhoto || '',
      },
      emergencyFee: fee,
      minChargeableSeconds: MIN_CHARGEABLE_SECONDS,
      startTime: call.startTime,
      status: 'calling',
      triageUrgency: scored.urgency,
      priorityScore: scored.score,
      doctorOnline: doctorUserId ? isUserOnline(doctorUserId) : false,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Poll queue position for a queued emergency request
// @route   GET /api/emergency/queue/:id
// @access  Private/Patient
export const getEmergencyQueueStatus = async (req, res) => {
  try {
    await assignQueuedCalls();

    const call = await EmergencyCall.findById(req.params.id);
    if (!call) return res.status(404).json({ message: 'Emergency request not found.' });
    if (String(call.patientId) !== String(req.user._id)) {
      return res.status(403).json({ message: 'Not authorised.' });
    }

    if (call.status === 'queued') {
      const position = await computeQueuePosition(call);
      if (position !== call.queuePosition) {
        call.queuePosition = position;
        await call.save();
      }
      return res.json({
        status: 'queued',
        callId: call._id,
        queuePosition: position,
        triageUrgency: call.triageUrgency,
        priorityScore: call.priorityScore,
        message: `You are #${position} in the emergency priority queue.`,
      });
    }

    if (call.status === 'cancelled') {
      return res.json({ status: 'cancelled', callId: call._id, message: call.waiverReason || 'This request was closed.' });
    }

    // A doctor took this call - hand back the assignment
    const doctor = await Doctor.findById(call.doctorId).populate('userId', 'name profilePhoto');
    res.json({
      status: call.status,
      callId: call._id,
      assignedDoctor: doctor
        ? {
            _id: doctor._id,
            userId: String(doctor.userId?._id || doctor.userId || ''),
            name: `Dr. ${doctor.userId?.name || 'Emergency Specialist'}`,
            specialization: doctor.specialization,
            hospital: doctor.currentHospital || doctor.clinicName || 'CareFlow Emergency Trauma Unit',
            profilePhoto: doctor.userId?.profilePhoto || '',
          }
        : null,
      emergencyFee: call.emergencyFee || 499,
      doctorOnline: doctor?.userId ? isUserOnline(doctor.userId._id) : false,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Doctor accepts an incoming emergency call
// @route   POST /api/emergency/:id/accept
// @access  Private/Doctor
export const acceptEmergencyCall = async (req, res) => {
  try {
    const call = await EmergencyCall.findById(req.params.id);

    if (!call) {
      return res.status(404).json({ message: 'Emergency call session not found.' });
    }

    const doctor = await Doctor.findOne({ userId: req.user._id });
    if (!doctor || String(call.doctorId) !== String(doctor._id)) {
      return res.status(403).json({ message: 'This call is not assigned to you.' });
    }

    if (call.status === 'cancelled' || call.status === 'completed') {
      return res.status(410).json({ message: 'This call request has already ended.' });
    }

    if (call.status === 'calling') {
      call.status = 'connected';
      call.connectedAt = new Date();
      if (!call.startTime) call.startTime = new Date();
      await call.save();
    }

    // Tell the waiting patient the doctor joined (starts the billing timer)
    const io = getIO();
    if (io) {
      io.to(`user:${String(call.patientId)}`).emit('call:accepted', {
        callId: String(call._id),
        fromUserId: String(req.user._id),
      });
    }

    res.json({
      callId: call._id,
      status: call.status,
      connectedAt: call.connectedAt,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Shared helper for declining/cancelling an incoming call from the doctor side
const declineAndCancelCall = async (req, res) => {
  const call = await EmergencyCall.findById(req.params.id);
  if (!call) {
    return res.status(404).json({ message: 'Emergency call session not found.' });
  }

  const doctor = await Doctor.findOne({ userId: req.user._id });
  if (!doctor || extractId(call.doctorId) !== String(doctor._id)) {
    return res.status(403).json({ message: 'This call is not assigned to you.' });
  }

  if (call.status === 'completed' || call.status === 'cancelled') {
    return res.json({ success: true, callId: call._id, status: call.status });
  }

  if (!call.declinedBy.some((id) => String(id) === String(doctor._id))) {
    call.declinedBy.push(doctor._id);
  }
  call.status = 'cancelled';
  call.endTime = new Date();
  call.connectedDurationSeconds = 0;
  call.paymentStatus = 'waived';
  call.feeWaived = true;
  call.waiverReason = 'Call declined by doctor — no fee charged';
  await call.save();

  const io = getIO();
  if (io) {
    const payload = { callId: String(call._id), reason: 'declined' };
    if (call.patientId) io.to(`user:${String(call.patientId)}`).emit('call:ended', payload);
    io.to(`user:${String(req.user._id)}`).emit('call:ended', payload);
  }

  return res.json({
    success: true,
    callId: call._id,
    status: 'cancelled',
    message: 'Call declined and no fee charged.',
  });
};

// @desc    Doctor declines an incoming emergency call
// @route   POST /api/emergency/:id/reject
// @access  Private/Doctor
export const rejectEmergencyCall = async (req, res) => {
  try {
    return await declineAndCancelCall(req, res);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    End emergency call and apply the fee policy
// @route   POST /api/emergency/:id/end-call
// @access  Private
export const endEmergencyCall = async (req, res) => {
  try {
    const call = await EmergencyCall.findById(req.params.id).populate({
      path: 'doctorId',
      populate: { path: 'userId', select: 'name email' },
    });

    if (!call) {
      return res.status(404).json({ message: 'Emergency call session not found.' });
    }

    const doctorUser = await Doctor.findOne({ userId: req.user._id }).select('_id');
    const isCallDoctor = doctorUser && extractId(call.doctorId) === String(doctorUser._id);
    const isPatient = String(call.patientId) === String(req.user._id);
    if (!isCallDoctor && !isPatient) {
      return res.status(403).json({ message: 'Not authorised to end this call.' });
    }
    const isDoctorEnding = isCallDoctor;

    // Idempotent response if the peer or another request already closed this call
    if (call.status === 'completed' || call.status === 'cancelled') {
      return res.json({
        callId: call._id,
        durationSeconds: call.durationSeconds || 0,
        connectedDurationSeconds: call.connectedDurationSeconds || 0,
        durationFormatted: formatDuration(call.connectedDurationSeconds || 0),
        emergencyFee: call.emergencyFee || 499,
        chargeable: call.paymentStatus === 'unpaid',
        paymentStatus: call.paymentStatus,
        feeWaived: call.feeWaived,
        waiverReason: call.waiverReason,
        hasPrescription: Boolean(call.prescription?.issuedAt),
        doctorName: call.doctorId?.userId?.name ? `Dr. ${call.doctorId.userId.name}` : 'Emergency Doctor',
        message:
          call.paymentStatus === 'waived'
            ? 'This emergency call is fee-exempt. No payment is required.'
            : 'Emergency consultation ended. Please settle the consultation fee.',
      });
    }

    const endTime = new Date();
    const totalSeconds = call.startTime
      ? Math.max(0, Math.round((endTime - new Date(call.startTime)) / 1000))
      : 0;

    // Connected (billable) duration — measured from when the doctor accepted
    let connectedSeconds = 0;
    if (call.connectedAt) {
      connectedSeconds = Math.max(0, Math.round((endTime - new Date(call.connectedAt)) / 1000));
    }

    const neverConnected = !call.connectedAt && (call.status === 'calling' || call.status === 'queued');
    call.status = neverConnected ? 'cancelled' : 'completed';
    call.endTime = endTime;
    call.durationSeconds = totalSeconds;
    call.connectedDurationSeconds = connectedSeconds;
    if (req.body.connectionQuality && ['good', 'interfered', 'dropped'].includes(req.body.connectionQuality)) {
      call.connectionQuality = req.body.connectionQuality;
    }
    if (req.body.doctorNotes) call.doctorNotes = req.body.doctorNotes;

    // ── Fee policy ─────────────────────────────────────────────────────
    const minSecs = call.minChargeableSeconds || MIN_CHARGEABLE_SECONDS;
    const interfered = ['interfered', 'dropped'].includes(call.connectionQuality);

    if (neverConnected || connectedSeconds < minSecs || interfered) {
      call.paymentStatus = 'waived';
      call.feeWaived = true;
      call.waiverReason = neverConnected
        ? 'Call ended before connection — no consultation fee charged'
        : interfered
        ? 'Call quality interference — no consultation fee charged'
        : `Call connected for under ${minSecs} seconds — no consultation fee charged`;
    }

    await call.save();

    // Tell both dashboards this session is over (covers ends that did not
    // come through the peer's socket, e.g. leaving the queue or a REST-only
    // end). Frontends ignore duplicates via their endedRef guards.
    const io = getIO();
    if (io) {
      const endedPayload = {
        callId: String(call._id),
        reason: neverConnected ? 'cancelled' : 'ended_by_peer',
        endedBy: isDoctorEnding ? 'doctor' : 'patient',
      };
      io.to(`user:${String(call.patientId)}`).emit('call:ended', endedPayload);
      const docUserId = extractId(call.doctorId?.userId);
      if (docUserId) io.to(`user:${docUserId}`).emit('call:ended', endedPayload);
    }

    // A free slot just opened - fill it from the queue
    assignQueuedCalls().catch((err) => console.error('Queue assignment error:', err.message));

    res.json({
      callId: call._id,
      durationSeconds: totalSeconds,
      connectedDurationSeconds: connectedSeconds,
      durationFormatted: formatDuration(connectedSeconds),
      emergencyFee: call.emergencyFee || 499,
      chargeable: call.paymentStatus === 'unpaid',
      paymentStatus: call.paymentStatus,
      feeWaived: call.feeWaived,
      waiverReason: call.waiverReason,
      hasPrescription: Boolean(call.prescription?.issuedAt),
      doctorName: call.doctorId?.userId?.name ? `Dr. ${call.doctorId.userId.name}` : 'Emergency Doctor',
      message:
        call.paymentStatus === 'waived'
          ? 'This emergency call is fee-exempt. No payment is required.'
          : 'Emergency consultation ended. Please settle the consultation fee.',
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Issue an e-prescription for an emergency consultation
// @route   POST /api/emergency/:id/prescription
// @access  Private/Doctor
export const addEmergencyPrescription = async (req, res) => {
  try {
    const { diagnosis, advice, medicines, followUpDate } = req.body;

    const call = await EmergencyCall.findById(req.params.id).populate({
      path: 'doctorId',
      populate: { path: 'userId', select: 'name email' },
    });

    if (!call) {
      return res.status(404).json({ message: 'Emergency consultation not found.' });
    }

    const doctor = await Doctor.findOne({ userId: req.user._id });
    if (!doctor || extractId(call.doctorId) !== String(doctor._id)) {
      return res.status(403).json({ message: 'Only the treating doctor can issue this prescription.' });
    }

    const cleanedMedicines = Array.isArray(medicines)
      ? medicines
          .filter((m) => m?.name?.trim())
          .map((m) => ({
            name: m.name.trim(),
            dosage: (m.dosage || '').trim(),
            duration: Number(m.duration) || 3,
            startDate: m.startDate || new Date().toISOString().slice(0, 10),
          }))
      : [];

    call.prescription = {
      diagnosis: (diagnosis || '').trim(),
      advice: (advice || '').trim(),
      medicines: cleanedMedicines,
      followUpDate: (followUpDate || '').trim(),
      issuedAt: new Date(),
    };
    await call.save();

    // Email the prescription to the patient
    const patientUser = await User.findById(call.patientId).select('name email').lean();
    if (patientUser?.email) {
      sendEmergencyPrescriptionEmail({
        patientName: patientUser.name || 'Patient',
        patientEmail: patientUser.email,
        doctorName: call.doctorId?.userId?.name || 'Emergency Specialist',
        diagnosis: call.prescription.diagnosis,
        medicines: call.prescription.medicines,
        advice: call.prescription.advice,
        followUpDate: call.prescription.followUpDate,
      }).catch((err) => console.error('Error sending prescription email:', err.message));
    }

    // Push to the patient if they are still in the call window
    const io = getIO();
    if (io) {
      io.to(`user:${String(call.patientId)}`).emit('emergency:prescription', {
        callId: String(call._id),
        prescription: call.prescription,
      });
    }

    res.json({
      success: true,
      callId: call._id,
      prescription: call.prescription,
      message: 'Digital prescription issued and emailed to the patient.',
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Doctor waives an emergency fee for a patient (within 24h of call end)
// @route   POST /api/emergency/:id/waive
// @access  Private/Doctor
export const waiveEmergencyFee = async (req, res) => {
  try {
    const { reason } = req.body;

    const call = await EmergencyCall.findById(req.params.id).populate({
      path: 'doctorId',
      populate: { path: 'userId', select: 'name email' },
    });

    if (!call) {
      return res.status(404).json({ message: 'Emergency record not found.' });
    }

    const doctor = await Doctor.findOne({ userId: req.user._id });
    if (!doctor || extractId(call.doctorId) !== String(doctor._id)) {
      return res.status(403).json({ message: 'Only the doctor who handled this call can waive its fee.' });
    }

    if (call.paymentStatus === 'paid') {
      return res.status(400).json({ message: 'This fee has already been paid and cannot be waived.' });
    }

    if (call.paymentStatus === 'waived') {
      return res.status(400).json({ message: 'This fee has already been waived.' });
    }

    const endedAt = call.endTime ? new Date(call.endTime) : null;
    if (!endedAt || Date.now() - endedAt.getTime() > WAIVER_WINDOW_MS) {
      return res.status(400).json({
        message: 'Fee waivers are only allowed within 24 hours of the call ending. The patient must clear this due.',
      });
    }

    call.paymentStatus = 'waived';
    call.feeWaived = true;
    call.waiverReason = (reason || 'Fee waived by emergency doctor').trim().slice(0, 300);
    call.waivedBy = req.user._id;
    call.waivedAt = new Date();

    await call.save();

    res.json({
      success: true,
      callId: call._id,
      paymentStatus: 'waived',
      waiverReason: call.waiverReason,
      message: 'Emergency consultation fee waived for this patient. Their account is now clear of dues.',
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Pay emergency call fee directly
// @route   POST /api/emergency/:id/pay
// @access  Private/Patient
export const payEmergencyDue = async (req, res) => {
  try {
    const { paymentMethod } = req.body;

    const call = await EmergencyCall.findById(req.params.id).populate([
      { path: 'patientId', select: 'name email' },
      { path: 'doctorId', populate: { path: 'userId', select: 'name' } },
    ]);

    if (!call) {
      return res.status(404).json({ message: 'Emergency record not found.' });
    }

    if (String(call.patientId?._id || call.patientId) !== String(req.user._id)) {
      return res.status(403).json({ message: 'You can only pay your own emergency dues.' });
    }

    if (call.paymentStatus === 'paid') {
      return res.status(400).json({ message: 'This emergency fee has already been paid.' });
    }

    if (call.paymentStatus === 'waived') {
      return res.status(400).json({ message: `This fee was waived: ${call.waiverReason}. No payment is required.` });
    }

    const txnId = `EMG-${Date.now()}-${Math.random().toString(36).substring(2, 7).toUpperCase()}`;

    call.paymentStatus = 'paid';
    call.paidAt = new Date();
    call.paymentMethod = paymentMethod || 'upi';
    call.transactionId = txnId;

    await call.save();

    // Send email receipt
    if (call.patientId?.email) {
      const durationStr = formatDuration(call.connectedDurationSeconds || call.durationSeconds || 0);
      sendEmergencyCallReceiptEmail({
        patientName: call.patientId.name || 'Patient',
        patientEmail: call.patientId.email,
        doctorName: call.doctorId?.userId?.name || 'Emergency Specialist',
        duration: durationStr,
        amount: call.emergencyFee || 499,
        transactionId: txnId,
      }).catch((err) => console.error('Error sending emergency receipt:', err.message));
    }

    res.json({
      success: true,
      callId: call._id,
      paymentStatus: 'paid',
      transactionId: txnId,
      amount: call.emergencyFee || 499,
      message: 'Emergency fee paid successfully. Emergency calling line restored!',
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get all emergency call history for logged-in user (patient or doctor)
// @route   GET /api/emergency/history
// @access  Private
export const getEmergencyHistory = async (req, res) => {
  try {
    await cancelStaleCalls();

    let query = {};
    if (req.user.role === 'doctor') {
      const doctor = await Doctor.findOne({ userId: req.user._id });
      if (!doctor) return res.json([]);
      query = { doctorId: doctor._id };
    } else {
      query = { patientId: req.user._id };
    }

    const history = await EmergencyCall.find(query)
      .sort({ createdAt: -1 })
      .populate('patientId', 'name email phone')
      .populate('waivedBy', 'name')
      .populate({
        path: 'doctorId',
        populate: { path: 'userId', select: 'name email profilePhoto' },
      });

    res.json(history);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Doctor cancels/declines an incoming emergency call
// @route   POST /api/emergency/:id/cancel
// @access  Private/Doctor
export const cancelEmergencyCallHandler = async (req, res) => {
  try {
    return await declineAndCancelCall(req, res);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Lightweight call status lookup (fallback if Socket.io missed call:accepted / call:ended)
// @route   GET /api/emergency/:id/status
// @access  Private
export const getEmergencyCallStatus = async (req, res) => {
  try {
    const call = await EmergencyCall.findById(req.params.id).select(
      'patientId doctorId status connectedAt endTime waiverReason emergencyFee paymentStatus'
    );
    if (!call) return res.status(404).json({ message: 'Emergency call not found.' });

    const doctor = await Doctor.findOne({ userId: req.user._id }).select('_id');
    const isDoctor = doctor && extractId(call.doctorId) === String(doctor._id);
    const isPatient = String(call.patientId) === String(req.user._id);
    if (!isDoctor && !isPatient) {
      return res.status(403).json({ message: 'Not authorised.' });
    }

    res.json({
      callId: call._id,
      status: call.status,
      connectedAt: call.connectedAt || null,
      endTime: call.endTime || null,
      waiverReason: call.waiverReason || '',
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Store & relay a WebRTC signal (REST fallback alongside Socket.io)
// @route   POST /api/emergency/:id/signal
// @access  Private
export const postEmergencySignal = async (req, res) => {
  try {
    const { data, msgId = '' } = req.body;
    if (!data) return res.status(400).json({ message: 'Signal data is required.' });

    const call = await EmergencyCall.findById(req.params.id).populate('doctorId', 'userId');
    if (!call) return res.status(404).json({ message: 'Emergency call not found.' });

    const doctorUserId = extractId(call.doctorId?.userId);
    const patientUserId = String(call.patientId);
    const senderId = String(req.user._id);

    let toUserId = null;
    if (senderId === patientUserId) {
      toUserId = doctorUserId;
    } else if (senderId === doctorUserId) {
      toUserId = patientUserId;
    } else {
      return res.status(403).json({ message: 'Not authorised to signal on this call.' });
    }

    const updated = await EmergencyCall.findByIdAndUpdate(
      call._id,
      { $inc: { rtcSignalSeq: 1 } },
      { new: true, select: 'rtcSignalSeq' }
    );
    const seq = updated?.rtcSignalSeq || 1;
    await EmergencyCall.updateOne(
      { _id: call._id },
      {
        $push: {
          rtcSignals: {
            $each: [{ seq, msgId: String(msgId), fromUserId: senderId, toUserId: String(toUserId || ''), data }],
            $slice: -120,
          },
        },
      }
    );

    const signalType = data.offer ? 'offer' : data.answer ? 'answer' : data.candidate ? 'candidate' : 'other';
    console.log(`[RTC Signal] call=${call._id} seq=${seq} type=${signalType} from=${senderId} to=${toUserId}`);

    const io = getIO();
    if (io && toUserId) {
      io.to(`user:${toUserId}`).emit('webrtc:signal', {
        callId: String(call._id),
        fromUserId: senderId,
        msgId: String(msgId),
        data,
      });
    }

    res.status(201).json({ ok: true, seq });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Fetch WebRTC signals addressed to the caller after a given sequence number
// @route   GET /api/emergency/:id/signals
// @access  Private
export const getEmergencySignals = async (req, res) => {
  try {
    const afterSeq = Number(req.query.after || 0);
    const call = await EmergencyCall.findById(req.params.id)
      .select('patientId doctorId rtcSignals status')
      .populate('doctorId', 'userId')
      .lean();

    if (!call) return res.status(404).json({ message: 'Emergency call not found.' });

    const doctorUserId = extractId(call.doctorId?.userId);
    const patientUserId = String(call.patientId);
    const requesterId = String(req.user._id);

    if (requesterId !== patientUserId && requesterId !== doctorUserId) {
      return res.status(403).json({ message: 'Not authorised.' });
    }

    const signals = (call.rtcSignals || []).filter(
      (s) => s.seq > afterSeq && String(s.fromUserId) !== requesterId
    );

    res.json({
      status: call.status,
      signals: signals.map((s) => ({
        seq: s.seq,
        msgId: s.msgId,
        fromUserId: s.fromUserId,
        data: s.data,
      })),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get doctor active emergency call
// @route   GET /api/emergency/doctor/active-call
// @access  Private/Doctor
export const getDoctorActiveEmergencyCall = async (req, res) => {
  try {
    await cancelStaleCalls();

    const doctor = await Doctor.findOne({ userId: req.user._id });
    if (!doctor) {
      return res.json({ hasIncomingCall: false, call: null });
    }

    await assignQueuedCalls();

    const callingWindowStart = new Date(Date.now() - UNANSWERED_TTL_MS);
    const connectedWindowStart = new Date(Date.now() - ACTIVE_CALL_MAX_MS);
    const activeCall = await EmergencyCall.findOne({
      doctorId: doctor._id,
      declinedBy: { $ne: doctor._id },
      $or: [
        { status: 'calling', createdAt: { $gte: callingWindowStart } },
        { status: 'connected', createdAt: { $gte: connectedWindowStart } },
      ],
    })
      .sort({ createdAt: -1 })
      .populate('patientId', 'name email phone profilePhoto');

    if (!activeCall) {
      return res.json({ hasIncomingCall: false, call: null });
    }

    res.json({
      hasIncomingCall: true,
      call: {
        _id: activeCall._id,
        patient: {
          _id: activeCall.patientId?._id,
          name: activeCall.patientId?.name || 'Patient in Distress',
          email: activeCall.patientId?.email || '',
          phone: activeCall.patientId?.phone || '',
          profilePhoto: activeCall.patientId?.profilePhoto || '',
        },
        symptoms: activeCall.symptoms || 'Acute Emergency Medical Consultation',
        triageUrgency: activeCall.triageUrgency || '',
        startTime: activeCall.startTime || activeCall.createdAt,
        emergencyFee: activeCall.emergencyFee || 499,
        status: activeCall.status,
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
