import Appointment from '../models/Appointment.js';
import User from '../models/User.js';
import Doctor from '../models/Doctor.js';
import { sendAppointmentReminderEmail } from './emailService.js';
import { releaseExpiredReservations } from '../controllers/appointmentController.js';

/**
 * Background scheduler.
 *
 * 1. Sends an appointment reminder email to each patient 24 hours before
 *    their confirmed/pending visit (reminderSentAt guards against duplicates).
 * 2. Runs the expired-reservation cleanup so held slots are released.
 *
 * Runs once at boot and then on a fixed interval. No external cron needed,
 * which keeps the project deployable on a single Node process.
 */

const TICK_INTERVAL_MS = Number(process.env.SCHEDULER_INTERVAL_MS || 10 * 60 * 1000); // every 10 min
const REMINDER_WINDOW_MS = 24 * 60 * 60 * 1000;

export const sendDueAppointmentReminders = async () => {
  try {
    const now = new Date();
    const windowEnd = new Date(now.getTime() + REMINDER_WINDOW_MS);

    // Appointments that start within the next 24 hours and have not been
    // reminded yet. Status must be pending or confirmed.
    const upcoming = await Appointment.find({
      status: { $in: ['pending', 'confirmed'] },
      reminderSentAt: null,
      paymentStatus: { $in: ['paid', 'pay_at_clinic', 'unpaid'] },
    })
      .populate({ path: 'doctorId', populate: { path: 'userId', select: 'name' } })
      .lean();

    let sent = 0;

    for (const appt of upcoming) {
      const startsAt = new Date(`${appt.date}T${appt.time || '09:00'}`);
      if (Number.isNaN(startsAt.getTime())) continue;

      // Only remind inside the window, and never for something already past
      if (startsAt <= now || startsAt > windowEnd) continue;

      const patient = await User.findById(appt.userId).select('name email').lean();
      if (!patient?.email) continue;

      await sendAppointmentReminderEmail({
        patientName: patient.name || 'Patient',
        patientEmail: patient.email,
        doctorName: appt.doctorId?.userId?.name || 'Doctor',
        specialization: appt.doctorId?.specialization || 'General Medicine',
        date: appt.date,
        time: appt.time,
        reason: appt.reason,
        clinicCity: appt.doctorId?.clinicCity || '',
      });

      await Appointment.updateOne({ _id: appt._id }, { reminderSentAt: new Date() });
      sent += 1;
    }

    if (sent > 0) console.log(`⏰ [SCHEDULER] Sent ${sent} appointment reminder email(s).`);
    return sent;
  } catch (err) {
    console.error('⏰ [SCHEDULER] Reminder run failed:', err.message);
    return 0;
  }
};

export const startScheduler = () => {
  const run = async () => {
    await sendDueAppointmentReminders();
    const released = await releaseExpiredReservations();
    if (released > 0) console.log(`🧹 [SCHEDULER] Released ${released} expired slot reservation(s).`);
  };

  // Stagger the first run slightly so server boot stays fast
  setTimeout(run, 15 * 1000);
  const interval = setInterval(run, TICK_INTERVAL_MS);
  interval.unref?.();

  console.log(`⏰ [SCHEDULER] Appointment reminders + slot cleanup running every ${Math.round(TICK_INTERVAL_MS / 60000)} min.`);

  return { run, interval };
};
