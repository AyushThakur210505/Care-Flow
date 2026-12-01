import Message from '../models/Message.js';
import Appointment from '../models/Appointment.js';
import EmergencyCall from '../models/EmergencyCall.js';
import Doctor from '../models/Doctor.js';
import User from '../models/User.js';
import { getIO } from '../config/socket.js';

/**
 * List conversations for the logged-in user.
 * A "conversation" is identified by a participant pair (userId1 + userId2).
 */
export const listConversations = async (req, res) => {
  try {
    const isDoctor = req.user.role === 'doctor';

    if (isDoctor) {
      const doctor = await Doctor.findOne({ userId: req.user._id });
      if (!doctor) {
        return res.json([]);
      }

      const appointmentPatientIds = await Appointment.find({ doctorId: doctor._id }).distinct('userId');
      const messagePatientIds = await Message.find({ doctorId: doctor._id }).distinct('patientId');
      const uniquePatientIds = [...new Set([...appointmentPatientIds.map(String), ...messagePatientIds.map(String)])];

      const patients = await User.find({ _id: { $in: uniquePatientIds } }).select('name email profilePhoto role').lean();

      const conversations = await Promise.all(
        patients.map(async (patient) => {
          const last = await Message.findOne({ patientId: patient._id, doctorId: doctor._id })
            .sort({ createdAt: -1 })
            .lean();

          const unread = await Message.countDocuments({
            patientId: patient._id,
            doctorId: doctor._id,
            recipientId: req.user._id,
            readAt: null,
          });

          return {
            id: patient._id,
            participantType: 'patient',
            patient: {
              _id: patient._id,
              name: patient.name,
              email: patient.email,
              profilePhoto: patient.profilePhoto || '',
            },
            lastMessage: last?.text || '',
            lastMessageAt: last?.createdAt || null,
            unreadCount: unread,
          };
        })
      );

      return res.json(
        conversations.sort((a, b) => new Date(b.lastMessageAt || 0) - new Date(a.lastMessageAt || 0))
      );
    }

    // Patient role
    const appointmentDoctorIds = await Appointment.find({ userId: req.user._id }).distinct('doctorId');
    const messageDoctorIds = await Message.find({ patientId: req.user._id }).distinct('doctorId');
    const uniqueDoctorIds = [...new Set([...appointmentDoctorIds.map(String), ...messageDoctorIds.map(String)])];

    const doctors = await Doctor.find({ _id: { $in: uniqueDoctorIds } })
      .populate('userId', 'name email profilePhoto')
      .lean();

    const conversations = await Promise.all(
      doctors.map(async (doctor) => {
        const last = await Message.findOne({ patientId: req.user._id, doctorId: doctor._id })
          .sort({ createdAt: -1 })
          .lean();

        const unread = await Message.countDocuments({
          patientId: req.user._id,
          doctorId: doctor._id,
          recipientId: req.user._id,
          readAt: null,
        });

        return {
          id: doctor._id,
          participantType: 'doctor',
          doctor: {
            _id: doctor._id,
            userId: doctor.userId?._id,
            name: doctor.userId?.name || 'Doctor',
            email: doctor.userId?.email || '',
            specialization: doctor.specialization,
            experience: doctor.experience,
            profilePhoto: doctor.userId?.profilePhoto || '',
            availableDays: doctor.availableDays || [],
            availableTiming: doctor.availableTiming || null,
          },
          lastMessage: last?.text || '',
          lastMessageAt: last?.createdAt || null,
          unreadCount: unread,
        };
      })
    );

    res.json(
      conversations.sort((a, b) => new Date(b.lastMessageAt || 0) - new Date(a.lastMessageAt || 0))
    );
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * List contacts available to start a conversation with.
 * For doctors: their appointed patients.
 * For patients: all approved verified doctors.
 */
export const listContacts = async (req, res) => {
  try {
    const isDoctor = req.user.role === 'doctor';

    if (isDoctor) {
      const doctor = await Doctor.findOne({ userId: req.user._id });
      if (!doctor) return res.json([]);

      const apptPatientIds = await Appointment.find({ doctorId: doctor._id }).distinct('userId');
      const msgPatientIds = await Message.find({ doctorId: doctor._id }).distinct('patientId');
      const patientIds = [...new Set([...apptPatientIds.map(String), ...msgPatientIds.map(String)])];
      const patients = await User.find({ _id: { $in: patientIds } }).select('name email profilePhoto').lean();
      return res.json(patients.map(p => ({ id: p._id, name: p.name, email: p.email, profilePhoto: p.profilePhoto })));
    }

    // Return all approved verified doctors
    const doctors = await Doctor.find({ verificationStatus: 'approved' })
      .populate('userId', 'name email profilePhoto')
      .lean();

    res.json(
      doctors.map((d) => ({
        id: d._id,
        doctorId: d._id,
        name: d.userId?.name || 'Doctor',
        specialization: d.specialization,
        experience: d.experience,
        profilePhoto: d.userId?.profilePhoto || '',
      }))
    );
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * List messages with a specific participant.
 */
export const listMessages = async (req, res) => {
  try {
    const isDoctor = req.user.role === 'doctor';
    const { participantId } = req.params;

    if (isDoctor) {
      const doctor = await Doctor.findOne({ userId: req.user._id });
      if (!doctor) return res.status(404).json({ message: 'Doctor profile not found.' });

      const messages = await Message.find({ patientId: participantId, doctorId: doctor._id })
        .populate('senderId', 'name role profilePhoto')
        .sort({ createdAt: 1 });

      // Mark unread messages sent to doctor as read
      await Message.updateMany(
        { patientId: participantId, doctorId: doctor._id, recipientId: req.user._id, readAt: null },
        { $set: { readAt: new Date() } }
      );

      return res.json(messages);
    }

    // Patient role
    const doctor = await Doctor.findById(participantId).populate('userId', 'name email');
    if (!doctor) return res.status(404).json({ message: 'Doctor not found.' });

    const messages = await Message.find({ patientId: req.user._id, doctorId: doctor._id })
      .populate('senderId', 'name role profilePhoto')
      .sort({ createdAt: 1 });

    // Mark unread messages sent to patient as read
    await Message.updateMany(
      { patientId: req.user._id, doctorId: doctor._id, recipientId: req.user._id, readAt: null },
      { $set: { readAt: new Date() } }
    );

    res.json(messages);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Send a message to a participant.
 */
export const sendMessage = async (req, res) => {
  try {
    const participantId = req.params.participantId || req.body.participantId;
    const { text } = req.body;

    if (!participantId || !text?.trim()) {
      return res.status(400).json({
        message: 'participantId and text are required.',
      });
    }

    const isDoctor = req.user.role === 'doctor';

    let message;
    let recipientUserId;
    if (isDoctor) {
      const doctor = await Doctor.findOne({ userId: req.user._id });
      if (!doctor) return res.status(404).json({ message: 'Doctor profile not found.' });

      const patient = await User.findById(participantId);
      if (!patient) return res.status(404).json({ message: 'Patient not found.' });

      message = await Message.create({
        patientId: patient._id,
        doctorId: doctor._id,
        senderId: req.user._id,
        recipientId: patient._id,
        text: text.trim(),
      });
      recipientUserId = String(patient._id);
    } else {
      const doctor = await Doctor.findById(participantId).populate('userId', '_id name');
      if (!doctor?.userId?._id) return res.status(404).json({ message: 'Doctor not found.' });

      message = await Message.create({
        patientId: req.user._id,
        doctorId: doctor._id,
        senderId: req.user._id,
        recipientId: doctor.userId._id,
        text: text.trim(),
      });
      recipientUserId = String(doctor.userId._id);
    }

    // Emit new message to partner via Socket.io
    emitNewMessage(recipientUserId, { text: text.trim(), messageId: message._id }).catch(() => {});

    const populated = await message.populate('senderId', 'name role profilePhoto');
    res.status(201).json(populated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Mark messages as read.
 */
export const markAsRead = async (req, res) => {
  try {
    const { participantId } = req.params;
    const userId = req.user._id;

    const isDoctor = req.user.role === 'doctor';

    if (isDoctor) {
      const doctor = await Doctor.findOne({ userId: req.user._id });
      if (doctor) {
        await Message.updateMany(
          { patientId: participantId, doctorId: doctor._id, recipientId: userId, readAt: null },
          { $set: { readAt: new Date() } }
        );
      }
    } else {
      await Message.updateMany(
        { patientId: userId, doctorId: participantId, recipientId: userId, readAt: null },
        { $set: { readAt: new Date() } }
      );
    }

    // Emit updated unread count
    emitUnredCountUpdate(userId).catch(() => {});

    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Get unread count for the dashboard sidebar.
 */
export const unreadCount = async (req, res) => {
  try {
    const isDoctor = req.user.role === 'doctor';

    if (isDoctor) {
      const doctor = await Doctor.findOne({ userId: req.user._id });
      if (!doctor) return res.json({ count: 0 });
      const count = await Message.countDocuments({
        doctorId: doctor._id,
        recipientId: req.user._id,
        readAt: null,
      });
      return res.json({ count });
    }

    const count = await Message.countDocuments({
      patientId: req.user._id,
      recipientId: req.user._id,
      readAt: null,
    });
    res.json({ count });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Emit a new message to partner via Socket.io.
 */
export const emitNewMessage = async (partnerId, { text, messageId }) => {
  const io = getIO();
  if (!io) return;
  let fromUserName = 'Unknown';
  if (messageId) {
    try {
      const msg = await Message.findById(messageId).populate('senderId', 'name');
      if (msg?.senderId?.name) fromUserName = msg.senderId.name;
    } catch {
      fromUserName = 'Unknown';
    }
  }
  io.to(`user:${partnerId}`).emit('message:new', {
    messageId,
    text,
    fromUserName,
  });
};

/**
 * Emit unread count update to a specific user.
 */
export const emitUnredCountUpdate = async (partnerId) => {
  const io = getIO();
  if (!io) return;
  const count = await Message.countDocuments({
    recipientId: partnerId,
    readAt: null,
  });
  io.to(`user:${partnerId}`).emit('message:unread-count', { count });
};

/**
 * Emit a message to all participants of an emergency call.
 * Used when a doctor sends a clinical instruction during an emergency call.
 */
export const emitEmergencyMessage = async (callId, { text, senderId }) => {
  const io = getIO();
  if (!io) return;

  // Send to both patient and doctor rooms
  if (callId) {
    io.to(`call:${callId}`).emit('emergency:message', {
      callId,
      text,
      senderId,
    });
  }
};

/**
 * Recompute unread counters for all active conversations.
 * Called on scheduler tick.
 */
export const recomputeUnreadCounters = async (userId) => {
  const io = getIO();
  if (!io || !userId) return;
  emitUnredCountUpdate(userId).catch(() => {});
};
