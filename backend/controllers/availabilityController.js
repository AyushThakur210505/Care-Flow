import Doctor from '../models/Doctor.js';
import Appointment from '../models/Appointment.js';
import { sendAppointmentRescheduledEmail } from '../utils/emailService.js';

/* ── helpers ──────────────────────────────────────────────────────────── */

/**
 * Convert "HH:MM" → total minutes from midnight.
 */
const toMinutes = (hhmm) => {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
};

/**
 * Convert total minutes → zero-padded "HH:MM".
 */
const toHHMM = (mins) => {
  const h = Math.floor(mins / 60).toString().padStart(2, '0');
  const m = (mins % 60).toString().padStart(2, '0');
  return `${h}:${m}`;
};

/**
 * Get short weekday name ("Mon", "Tue", …) from a YYYY-MM-DD string.
 * Uses UTC to avoid local-timezone day-shift bugs.
 */
const dayShortName = (dateStr) => {
  const [y, mo, d] = dateStr.split('-').map(Number);
  // Date.UTC so we stay in UTC – avoids +5:30 / -X shifting the date
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
};

/**
 * Normalize doctor's availableDays into an array of short weekday names:
 * ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
 */
export const normalizeWorkingDays = (availableDays) => {
  const ALL_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  if (!availableDays || !Array.isArray(availableDays) || availableDays.length === 0) {
    return ALL_DAYS;
  }

  const isAll = availableDays.some((d) => {
    if (!d || typeof d !== 'string') return false;
    const s = d.trim().toLowerCase();
    return s.includes('all') || s.includes('every') || s.includes('daily');
  });

  if (isAll) return ALL_DAYS;

  const DAY_MAP = {
    sun: 'Sun', sunday: 'Sun',
    mon: 'Mon', monday: 'Mon',
    tue: 'Tue', tuesday: 'Tue',
    wed: 'Wed', wednesday: 'Wed',
    thu: 'Thu', thursday: 'Thu',
    fri: 'Fri', friday: 'Fri',
    sat: 'Sat', saturday: 'Sat',
  };

  const parsed = new Set();
  for (const item of availableDays) {
    if (!item || typeof item !== 'string') continue;
    const parts = item.split(/[\s,]+/);
    for (const p of parts) {
      const clean = p.trim().toLowerCase();
      if (DAY_MAP[clean]) {
        parsed.add(DAY_MAP[clean]);
      } else if (clean.length >= 3 && DAY_MAP[clean.slice(0, 3)]) {
        parsed.add(DAY_MAP[clean.slice(0, 3)]);
      }
    }
  }

  return parsed.size > 0 ? Array.from(parsed) : ALL_DAYS;
};

/**
 * Generate all slot start-times for a doctor on a given date,
 * then subtract already-booked ones.
 *
 * @returns {{ allSlots: string[], bookedSlots: string[], availableSlots: string[] }}
 */
export const generateSlots = async (doctor, dateStr) => {
  const start = doctor.availableTiming?.start || '09:00';
  const end   = doctor.availableTiming?.end   || '17:00';
  const duration = doctor.slotDuration || 30;

  const startMins = toMinutes(start);
  const endMins   = toMinutes(end);

  const allSlots = [];
  for (let t = startMins; t + duration <= endMins; t += duration) {
    allSlots.push(toHHMM(t));
  }

  // Fetch non-cancelled and active booked appointments on that day for this doctor
  const booked = await Appointment.find({
    doctorId: doctor._id,
    date:     dateStr,
    status:   { $nin: ['cancelled'] },
    $or: [
      { paymentStatus: { $in: ['paid', 'pay_at_clinic'] } },
      { paymentStatus: 'unpaid', reservationExpiresAt: { $gt: new Date() } },
    ],
  }).select('time');

  const bookedSlots = booked.map((a) => a.time);
  const availableSlots = allSlots.filter((s) => !bookedSlots.includes(s));

  return { allSlots, bookedSlots, availableSlots };
};

/* ── controllers ──────────────────────────────────────────────────────── */

// @desc    Get available slots for a doctor on a specific date
// @route   GET /api/availability/:doctorId/slots?date=YYYY-MM-DD
// @access  Public
export const getAvailableSlots = async (req, res) => {
  try {
    const { doctorId } = req.params;
    const { date }     = req.query; // YYYY-MM-DD

    if (!date) {
      return res.status(400).json({ message: 'Query param `date` is required (YYYY-MM-DD).' });
    }

    const doctor = await Doctor.findById(doctorId);
    if (!doctor || doctor.verificationStatus !== 'approved') {
      return res.status(404).json({ message: 'Doctor not found or not approved.' });
    }

    // Lazy cleanup: auto-release any expired unpaid reservations
    try {
      await Appointment.updateMany(
        {
          paymentStatus: 'unpaid',
          reservationExpiresAt: { $lt: new Date() },
          status: 'pending',
        },
        {
          $set: { status: 'cancelled', paymentStatus: 'failed' },
        }
      );
    } catch (cleanErr) {
      console.error('Lazy cleanup error:', cleanErr.message);
    }

    // Validate working day
    const dayName = dayShortName(date);
    const workingDays = normalizeWorkingDays(doctor.availableDays);
    if (!workingDays.includes(dayName)) {
      return res.status(200).json({
        date,
        available: [],
        reason: `Doctor does not work on this day (${dayName}). Available days: ${workingDays.join(', ')}.`,
      });
    }

    // Validate not on vacation
    if (doctor.unavailableDates && doctor.unavailableDates.includes(date)) {
      return res.status(200).json({
        date,
        available: [],
        reason: 'Doctor is unavailable on this date.',
      });
    }

    const { availableSlots, bookedSlots, allSlots } = await generateSlots(doctor, date);

    return res.json({
      date,
      slotDuration: doctor.slotDuration || 30,
      allSlots,
      bookedSlots,
      available: availableSlots,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

/**
 * Compute the next available working date for a doctor starting after dateStr
 */
export const getNextAvailableDate = (currentDateStr, doctor) => {
  const [y, mo, d] = currentDateStr.split('-').map(Number);
  const curDate = new Date(Date.UTC(y, mo - 1, d));
  const workingDays = normalizeWorkingDays(doctor.availableDays);
  const unavailable = new Set(doctor.unavailableDates || []);

  for (let offset = 1; offset <= 30; offset++) {
    const candidate = new Date(curDate.getTime() + offset * 86400000);
    const candStr = candidate.toISOString().slice(0, 10);
    const candDay = candidate.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });

    if (workingDays.includes(candDay) && !unavailable.has(candStr)) {
      return candStr;
    }
  }

  // Fallback to next day
  const fallback = new Date(curDate.getTime() + 86400000);
  return fallback.toISOString().slice(0, 10);
};

// @desc    Add a date to doctor's unavailable list (vacation / day off)
//          Automatically shifts all existing appointments on that day to next available day
//          and dispatches email notification to each affected patient.
// @route   POST /api/availability/unavailable
// @access  Private/Doctor
export const addUnavailableDate = async (req, res) => {
  try {
    const { date } = req.body; // YYYY-MM-DD
    if (!date) {
      return res.status(400).json({ message: '`date` field is required (YYYY-MM-DD).' });
    }

    const doctor = await Doctor.findOne({ userId: req.user._id });
    if (!doctor) {
      return res.status(404).json({ message: 'Doctor profile not found.' });
    }

    if (!doctor.unavailableDates.includes(date)) {
      doctor.unavailableDates.push(date);
      await doctor.save();
    }

    // Find all active/pending appointments for this doctor on the unavailable day
    const affectedAppointments = await Appointment.find({
      doctorId: doctor._id,
      date,
      status: { $in: ['pending', 'confirmed'] },
    }).populate('userId', 'name email');

    let shiftedCount = 0;
    let nextDate = null;

    if (affectedAppointments.length > 0) {
      nextDate = getNextAvailableDate(date, doctor);

      for (const apt of affectedAppointments) {
        apt.date = nextDate;
        await apt.save();
        shiftedCount += 1;

        // Dispatch reschedule email to patient
        if (apt.userId?.email) {
          sendAppointmentRescheduledEmail({
            patientName: apt.userId.name || 'Patient',
            patientEmail: apt.userId.email,
            doctorName: req.user.name || 'Your Doctor',
            originalDate: date,
            newDate: nextDate,
            time: apt.time,
            reason: 'Doctor scheduled leave',
          }).catch((err) => console.error('Error sending reschedule email:', err.message));
        }
      }
    }

    res.json({
      unavailableDates: doctor.unavailableDates,
      shiftedCount,
      rescheduledDate: nextDate,
      message: shiftedCount > 0
        ? `Doctor marked unavailable on ${date}. ${shiftedCount} appointment(s) automatically shifted to ${nextDate} and patients notified via email.`
        : `Doctor marked unavailable on ${date}.`,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Remove a date from doctor's unavailable list
// @route   DELETE /api/availability/unavailable/:date
// @access  Private/Doctor
export const removeUnavailableDate = async (req, res) => {
  try {
    const { date } = req.params;

    const doctor = await Doctor.findOne({ userId: req.user._id });
    if (!doctor) {
      return res.status(404).json({ message: 'Doctor profile not found.' });
    }

    doctor.unavailableDates = doctor.unavailableDates.filter((d) => d !== date);
    await doctor.save();

    res.json({ unavailableDates: doctor.unavailableDates });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// @desc    Get the doctor's own unavailable dates list
// @route   GET /api/availability/unavailable/me
// @access  Private/Doctor
export const getMyUnavailableDates = async (req, res) => {
  try {
    const doctor = await Doctor.findOne({ userId: req.user._id }).select('unavailableDates slotDuration');
    if (!doctor) {
      return res.status(404).json({ message: 'Doctor profile not found.' });
    }
    res.json({ unavailableDates: doctor.unavailableDates, slotDuration: doctor.slotDuration });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};
