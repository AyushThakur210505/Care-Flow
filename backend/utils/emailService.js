import nodemailer from 'nodemailer';

let transporter = null;

const getTransporter = () => {
  if (transporter) return transporter;

  const hasCredentials = process.env.SMTP_USER && process.env.SMTP_PASS;
  if (!hasCredentials) {
    return null;
  }

  const host = process.env.SMTP_HOST || 'smtp.gmail.com';
  const port = Number(process.env.SMTP_PORT) || 587;
  const secure = port === 465;

  transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  return transporter;
};

const dispatchViaResend = async ({ to, subject, html }) => {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return false;

  const fromAddress = process.env.RESEND_FROM?.trim() || 'CareFlow Healthcare <onboarding@resend.dev>';
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: fromAddress,
      to: Array.isArray(to) ? to : [to],
      subject,
      html,
    }),
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(`Resend HTTP ${response.status}: ${errText}`);
  }

  const data = await response.json().catch(() => ({}));
  console.log(`✅ [EMAIL DISPATCHED] Sent to ${to} via Resend (id: ${data.id || 'ok'}).`);
  return true;
};

const dispatchEmail = async ({ from, to, subject, html }) => {
  // 1. Prefer HTTPS Resend API when configured (works on Render free tier where SMTP is blocked)
  if (process.env.RESEND_API_KEY?.trim()) {
    try {
      await dispatchViaResend({ to, subject, html });
      return;
    } catch (err) {
      console.warn(`⚠️ [EMAIL NOTICE] Resend delivery failed: ${err.message}`);
      // Fall back to SMTP only if not running on Render/cloud where SMTP ports are blocked
      if (process.env.RENDER) return;
    }
  }

  const transport = getTransporter();
  if (!transport) {
    console.log(`ℹ️ [EMAIL SERVICE] No email provider configured. Running in Development Simulation Mode.`);
    console.log(`ℹ️ [EMAIL SERVICE] OTP / Notification printed above in terminal console for easy testing.\n`);
    return;
  }

  try {
    const rawFrom = process.env.SMTP_FROM?.trim();
    const sender =
      from ||
      (rawFrom
        ? rawFrom.includes('<')
          ? rawFrom
          : `"CareFlow Healthcare" <${rawFrom}>`
        : `"CareFlow Healthcare" <${process.env.SMTP_USER}>`);
    await transport.sendMail({
      from: sender,
      to,
      subject,
      html,
    });
    console.log(`✅ [EMAIL DISPATCHED] Real email successfully sent to ${to} via SMTP.`);
  } catch (err) {
    console.warn(`⚠️ [EMAIL NOTICE] SMTP delivery note: ${err.message}.`);
    console.warn(`   If using Gmail, ensure you are using a 16-character App Password (not your normal Gmail password).`);
  }
};

const logEmailToConsole = (type, to, subject, details) => {
  console.log('\n======================================================');
  console.log(`📧 [CAREFLOW EMAIL NOTIFICATION DISPATCHED]`);
  console.log(`TYPE    : ${type}`);
  console.log(`TO      : ${to}`);
  console.log(`SUBJECT : ${subject}`);
  console.log(`TIME    : ${new Date().toLocaleString()}`);
  console.log('------------------------------------------------------');
  Object.entries(details).forEach(([key, val]) => {
    console.log(`${key.padEnd(20)}: ${val}`);
  });
  console.log('======================================================\n');
};

/**
 * Dispatched when a doctor submits their registration application
 */
export const sendDoctorApplicationReceivedEmail = async ({
  name,
  email,
  councilRegistrationNumber,
  specialization,
  qualification,
}) => {
  const subject = 'CareFlow Medical Directorate — Application Received & Under Review';
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
      <div style="text-align: center; margin-bottom: 24px;">
        <h2 style="color: #0f766e; margin: 0;">CareFlow Healthcare</h2>
        <p style="color: #64748b; font-size: 14px; margin-top: 4px;">Medical Professional Credentialing & Verification</p>
      </div>

      <p style="font-size: 16px; color: #1e293b;">Dear <strong>Dr. ${name}</strong>,</p>

      <p style="color: #334155; line-height: 1.6;">
        Thank you for applying to practice on <strong>CareFlow</strong>. We have successfully received your medical credentials and registration documents.
      </p>

      <div style="background-color: #f8fafc; border-left: 4px solid #0f766e; padding: 14px 16px; margin: 20px 0; border-radius: 4px;">
        <h4 style="margin: 0 0 10px 0; color: #0f766e;">Submitted Application Summary:</h4>
        <p style="margin: 4px 0; font-size: 14px;"><strong>Specialization:</strong> ${specialization || 'General Medicine'}</p>
        <p style="margin: 4px 0; font-size: 14px;"><strong>Qualification:</strong> ${qualification || 'MBBS'}</p>
        <p style="margin: 4px 0; font-size: 14px;"><strong>Council Reg. No:</strong> ${councilRegistrationNumber || 'Under Review'}</p>
        <p style="margin: 4px 0; font-size: 14px;"><strong>Status:</strong> <span style="background-color: #fef3c7; color: #92400e; padding: 2px 8px; border-radius: 4px; font-weight: bold;">Pending Administrative Verification</span></p>
      </div>

      <p style="color: #334155; line-height: 1.6;">
        Our Medical Review Board verifies medical council registrations and degrees to protect patient safety. You will receive an official approval email once verification is completed.
      </p>

      <p style="color: #64748b; font-size: 13px; margin-top: 30px; border-top: 1px solid #e2e8f0; padding-top: 15px;">
        Warm regards,<br />
        <strong>CareFlow Medical Board & Administration Team</strong>
      </p>
    </div>
  `;

  logEmailToConsole('DOCTOR_APPLICATION_SUBMITTED', email, subject, {
    'Doctor Name': `Dr. ${name}`,
    'Council Reg #': councilRegistrationNumber,
    'Specialty': specialization,
    'Status': 'Pending Verification',
  });

  await dispatchEmail({
    from: '"CareFlow Medical Board" <noreply@careflow.com>',
    to: email,
    subject,
    html,
  });
};

/**
 * Dispatched when Admin approves doctor application
 */
export const sendDoctorApprovalEmail = async ({ name, email, specialization }) => {
  const subject = 'Congratulations! Your CareFlow Doctor Profile is Approved';
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
      <div style="text-align: center; margin-bottom: 24px;">
        <h2 style="color: #0f766e; margin: 0;">CareFlow Healthcare</h2>
        <span style="display: inline-block; background-color: #d1fae5; color: #065f46; font-weight: bold; padding: 4px 12px; border-radius: 999px; margin-top: 8px; font-size: 12px;">
          ✓ VERIFIED PRACTITIONER
        </span>
      </div>

      <p style="font-size: 16px; color: #1e293b;">Dear <strong>Dr. ${name}</strong>,</p>

      <p style="color: #334155; line-height: 1.6;">
        We are pleased to inform you that your medical qualifications, council license, and practice details have been <strong>verified and approved</strong> by the CareFlow Medical Administration.
      </p>

      <div style="background-color: #ecfdf5; border-left: 4px solid #10b981; padding: 14px 16px; margin: 20px 0; border-radius: 4px;">
        <h4 style="margin: 0 0 10px 0; color: #065f46;">Account Status: Active & Listed</h4>
        <p style="margin: 4px 0; font-size: 14px;"><strong>Specialty:</strong> ${specialization}</p>
        <p style="margin: 4px 0; font-size: 14px;"><strong>Appointment Booking:</strong> Enabled</p>
        <p style="margin: 4px 0; font-size: 14px;"><strong>Public Directory:</strong> Listed on CareFlow</p>
      </div>

      <p style="color: #334155; line-height: 1.6;">
        You can now sign in to your Doctor Portal to manage your consultation schedule, access telemedicine charts, and issue electronic prescriptions.
      </p>

      <p style="color: #64748b; font-size: 13px; margin-top: 30px; border-top: 1px solid #e2e8f0; padding-top: 15px;">
        Warm regards,<br />
        <strong>CareFlow Administration</strong>
      </p>
    </div>
  `;

  logEmailToConsole('DOCTOR_APPLICATION_APPROVED', email, subject, {
    'Doctor Name': `Dr. ${name}`,
    'Specialty': specialization,
    'Status': 'Approved & Active',
    'Action': 'Allowed to accept patient appointments',
  });

  await dispatchEmail({
    from: '"CareFlow Medical Board" <noreply@careflow.com>',
    to: email,
    subject,
    html,
  });
};

/**
 * Dispatched when Admin rejects doctor application with feedback
 */
export const sendDoctorRejectionEmail = async ({ name, email, reason }) => {
  const subject = 'CareFlow Medical Directorate — Application Verification Update';
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 8px;">
      <h2 style="color: #dc2626; margin: 0 0 16px 0;">CareFlow Healthcare</h2>
      <p style="font-size: 16px; color: #1e293b;">Dear <strong>Dr. ${name}</strong>,</p>

      <p style="color: #334155; line-height: 1.6;">
        Thank you for your interest in joining CareFlow. Following a review of your application, our medical board was unable to approve your profile at this time.
      </p>

      ${reason ? `
        <div style="background-color: #fef2f2; border-left: 4px solid #ef4444; padding: 14px 16px; margin: 20px 0; border-radius: 4px;">
          <h4 style="margin: 0 0 6px 0; color: #991b1b;">Reviewer Notes:</h4>
          <p style="margin: 0; font-size: 14px; color: #7f1d1d;">${reason}</p>
        </div>
      ` : ''}

      <p style="color: #334155; line-height: 1.6;">
        You can log in to your account and re-upload valid medical certificates for secondary evaluation.
      </p>

      <p style="color: #64748b; font-size: 13px; margin-top: 30px; border-top: 1px solid #e2e8f0; padding-top: 15px;">
        Sincerely,<br />
        <strong>CareFlow Verification Directorate</strong>
      </p>
    </div>
  `;

  logEmailToConsole('DOCTOR_APPLICATION_REJECTED', email, subject, {
    'Doctor Name': `Dr. ${name}`,
    'Rejection Reason': reason || 'Documentation mismatch',
    'Status': 'Rejected / Requires Revision',
  });

  await dispatchEmail({
    from: '"CareFlow Medical Board" <noreply@careflow.com>',
    to: email,
    subject,
    html,
  });
};

/**
 * Dispatched when a user requests a password reset OTP
 */
export const sendPasswordResetOtpEmail = async ({ name, email, otp }) => {
  const subject = 'CareFlow — Your Password Reset Verification Code';
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 540px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <div style="text-align: center; margin-bottom: 24px;">
        <h2 style="color: #0f766e; margin: 0;">careflow</h2>
        <p style="color: #64748b; font-size: 13px; margin: 4px 0 0;">Password Recovery & Security Verification</p>
      </div>

      <p style="font-size: 15px; color: #1e293b;">Hello <strong>${name || 'User'}</strong>,</p>

      <p style="color: #475569; font-size: 14px; line-height: 1.6;">
        We received a request to reset the password for your CareFlow account. Use the one-time verification code (OTP) below to proceed with resetting your password:
      </p>

      <div style="text-align: center; margin: 28px 0;">
        <div style="display: inline-block; background: #f0fdf4; border: 2px dashed #0f766e; border-radius: 8px; padding: 14px 28px;">
          <span style="font-size: 32px; font-weight: 800; letter-spacing: 6px; color: #0f766e; font-family: monospace;">
            ${otp}
          </span>
        </div>
        <p style="color: #94a3b8; font-size: 12px; margin-top: 8px;">Valid for 10 minutes only</p>
      </div>

      <p style="color: #475569; font-size: 13px; line-height: 1.5;">
        If you did not request a password reset, you can safely ignore this email. Your current password will remain unchanged.
      </p>

      <div style="border-top: 1px solid #f1f5f9; margin-top: 24px; padding-top: 16px; color: #94a3b8; font-size: 12px; text-align: center;">
        CareFlow Healthcare Security Directorate
      </div>
    </div>
  `;

  logEmailToConsole('PASSWORD_RESET_OTP', email, subject, {
    'Recipient': name || 'User',
    'Verification OTP': otp,
    'Validity': '10 Minutes',
    'Security': 'One-Time Verification',
  });

  await dispatchEmail({
    from: '"CareFlow Security" <noreply@careflow.com>',
    to: email,
    subject,
    html,
  });
};

/**
 * Dispatched when a new user enters their email during registration and clicks Verify
 */
export const sendRegistrationOtpEmail = async ({ email, otp }) => {
  const subject = 'CareFlow — Verify Your Email Address';
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 540px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <div style="text-align: center; margin-bottom: 24px;">
        <h2 style="color: #0f766e; margin: 0; font-size: 26px;">careflow</h2>
        <p style="color: #64748b; font-size: 13px; margin: 4px 0 0;">New Account Registration Verification</p>
      </div>

      <p style="font-size: 15px; color: #1e293b;">Welcome to <strong>CareFlow</strong>,</p>

      <p style="color: #475569; font-size: 14px; line-height: 1.6;">
        To ensure this email belongs to you and prevent unauthorized account registration, please enter the verification code below to activate your registration form and set your password:
      </p>

      <div style="text-align: center; margin: 28px 0;">
        <div style="display: inline-block; background: #f0fdf4; border: 2px dashed #0f766e; border-radius: 8px; padding: 14px 28px;">
          <span style="font-size: 32px; font-weight: 800; letter-spacing: 6px; color: #0f766e; font-family: monospace;">
            ${otp}
          </span>
        </div>
        <p style="color: #94a3b8; font-size: 12px; margin-top: 8px;">Valid for 10 minutes only</p>
      </div>

      <p style="color: #475569; font-size: 13px; line-height: 1.5;">
        If you did not initiate this account creation request, you can safely ignore this email. No account will be created without this verification code.
      </p>

      <div style="border-top: 1px solid #f1f5f9; margin-top: 24px; padding-top: 16px; color: #94a3b8; font-size: 12px; text-align: center;">
        CareFlow Healthcare Security Directorate
      </div>
    </div>
  `;

  logEmailToConsole('REGISTRATION_OTP', email, subject, {
    'Recipient': email,
    'Verification Code': otp,
    'Validity': '10 Minutes',
    'Purpose': 'New Account Email Verification',
  });

  await dispatchEmail({
    from: '"CareFlow Security" <noreply@careflow.com>',
    to: email,
    subject,
    html,
  });
};

/**
 * Dispatched when a doctor marks themselves unavailable on a day,
 * shifting all patient bookings for that day to the next available date.
 */
export const sendAppointmentRescheduledEmail = async ({
  patientName,
  patientEmail,
  doctorName,
  originalDate,
  newDate,
  time,
  reason,
}) => {
  const subject = `Urgent Schedule Update: Your appointment with Dr. ${doctorName} has been rescheduled to ${newDate}`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <div style="text-align: center; margin-bottom: 24px;">
        <h2 style="color: #0f766e; margin: 0; font-size: 26px;">careflow</h2>
        <span style="display: inline-block; background-color: #fef3c7; color: #92400e; font-weight: bold; padding: 4px 12px; border-radius: 999px; margin-top: 8px; font-size: 12px;">
          ⚠ APPOINTMENT RESCHEDULED
        </span>
      </div>

      <p style="font-size: 16px; color: #1e293b;">Dear <strong>${patientName || 'Patient'}</strong>,</p>

      <p style="color: #334155; line-height: 1.6;">
        We are writing to inform you that <strong>Dr. ${doctorName}</strong> is unavailable on <strong>${originalDate}</strong>${reason ? ` (${reason})` : ''}.
      </p>

      <p style="color: #334155; line-height: 1.6;">
        To ensure continuity of your clinical care without needing you to re-book, your appointment has been automatically moved forward to the next working day:
      </p>

      <div style="background-color: #f0fdfa; border-left: 4px solid #0f766e; padding: 16px 20px; margin: 20px 0; border-radius: 6px;">
        <h4 style="margin: 0 0 10px 0; color: #0f766e;">Updated Appointment Details:</h4>
        <p style="margin: 4px 0; font-size: 14px;"><strong>Doctor:</strong> Dr. ${doctorName}</p>
        <p style="margin: 4px 0; font-size: 14px;"><strong>Original Date:</strong> <span style="text-decoration: line-through; color: #94a3b8;">${originalDate}</span></p>
        <p style="margin: 4px 0; font-size: 14px;"><strong>New Rescheduled Date:</strong> <strong style="color: #0f766e; font-size: 15px;">${newDate}</strong></p>
        <p style="margin: 4px 0; font-size: 14px;"><strong>Time Slot:</strong> ${time}</p>
        <p style="margin: 4px 0; font-size: 14px;"><strong>Status:</strong> Confirmed & Reserved</p>
      </div>

      <p style="color: #334155; line-height: 1.6;">
        If this updated time does not work for you, you can open your CareFlow dashboard to select an alternative date or request assistance. We sincerely apologize for any inconvenience caused.
      </p>

      <div style="border-top: 1px solid #f1f5f9; margin-top: 28px; padding-top: 16px; color: #94a3b8; font-size: 12px; text-align: center;">
        CareFlow Healthcare Operations & Patient Support Directorate
      </div>
    </div>
  `;

  logEmailToConsole('APPOINTMENT_AUTOMATICALLY_RESCHEDULED', patientEmail, subject, {
    'Patient': patientName,
    'Doctor': `Dr. ${doctorName}`,
    'Original Date': originalDate,
    'Rescheduled Date': newDate,
    'Slot Time': time,
  });

  await dispatchEmail({
    from: '"CareFlow Healthcare" <noreply@careflow.com>',
    to: patientEmail,
    subject,
    html,
  });
};

/**
 * Dispatched when an emergency call fee is cleared
 */
export const sendEmergencyCallReceiptEmail = async ({
  patientName,
  patientEmail,
  doctorName,
  duration,
  amount,
  transactionId,
}) => {
  const subject = `CareFlow Receipt: Emergency Consultation Payment (₹${amount})`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 540px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <div style="text-align: center; margin-bottom: 24px;">
        <h2 style="color: #0f766e; margin: 0;">careflow</h2>
        <p style="color: #64748b; font-size: 13px; margin: 4px 0 0;">Emergency Tele-Consultation Receipt</p>
      </div>

      <p style="font-size: 15px; color: #1e293b;">Hello <strong>${patientName}</strong>,</p>
      <p style="color: #475569; font-size: 14px; line-height: 1.6;">
        Your payment for the emergency consultation with <strong>Dr. ${doctorName}</strong> has been successfully received and settled.
      </p>

      <div style="background-color: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 14px 18px; margin: 18px 0;">
        <p style="margin: 4px 0; font-size: 14px;"><strong>Amount Paid:</strong> ₹${amount}</p>
        <p style="margin: 4px 0; font-size: 14px;"><strong>Consultation Duration:</strong> ${duration}</p>
        <p style="margin: 4px 0; font-size: 14px;"><strong>Transaction ID:</strong> ${transactionId || 'MOCK-TXN-SUCCESS'}</p>
        <p style="margin: 4px 0; font-size: 14px;"><strong>Status:</strong> <span style="color: #10b981; font-weight: bold;">Paid & Cleared</span></p>
      </div>

      <p style="color: #64748b; font-size: 13px;">Your emergency consultation line is now active and clear of outstanding dues.</p>
    </div>
  `;

  logEmailToConsole('EMERGENCY_DUE_SETTLED', patientEmail, subject, {
    'Patient': patientName,
    'Doctor': `Dr. ${doctorName}`,
    'Amount': `₹${amount}`,
    'Duration': duration,
  });

  await dispatchEmail({
    from: '"CareFlow Billing" <noreply@careflow.com>',
    to: patientEmail,
    subject,
    html,
  });
};

/**
 * Dispatched when a doctor issues a digital prescription after an emergency call
 */
export const sendEmergencyPrescriptionEmail = async ({
  patientName,
  patientEmail,
  doctorName,
  diagnosis,
  medicines,
  advice,
  followUpDate,
}) => {
  const subject = `CareFlow Digital Prescription from Dr. ${doctorName}`;

  const medicineRows = (medicines || [])
    .map(
      (m) => `
        <tr>
          <td style="padding: 8px 10px; border-bottom: 1px solid #e2e8f0; font-weight: 600; color: #1e293b;">${m.name}</td>
          <td style="padding: 8px 10px; border-bottom: 1px solid #e2e8f0; color: #475569;">${m.dosage || '-'}</td>
          <td style="padding: 8px 10px; border-bottom: 1px solid #e2e8f0; color: #475569;">${m.duration || '-'} days</td>
          <td style="padding: 8px 10px; border-bottom: 1px solid #e2e8f0; color: #475569;">${m.startDate || '-'}</td>
        </tr>`
    )
    .join('');

  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <div style="text-align: center; margin-bottom: 20px;">
        <h2 style="color: #0f766e; margin: 0;">careflow</h2>
        <span style="display: inline-block; background-color: #ecfdf5; color: #065f46; font-weight: bold; padding: 4px 12px; border-radius: 999px; margin-top: 8px; font-size: 12px;">
          DIGITAL EMERGENCY PRESCRIPTION
        </span>
      </div>

      <p style="font-size: 15px; color: #1e293b;">Dear <strong>${patientName || 'Patient'}</strong>,</p>
      <p style="color: #475569; font-size: 14px; line-height: 1.6;">
        Following your emergency video consultation, <strong>Dr. ${doctorName}</strong> has issued the following prescription.
      </p>

      ${diagnosis ? `
        <div style="background-color: #f8fafc; border-left: 4px solid #0f766e; padding: 14px 16px; margin: 18px 0; border-radius: 6px;">
          <h4 style="margin: 0 0 6px 0; color: #0f766e;">Clinical Assessment</h4>
          <p style="margin: 0; font-size: 14px; color: #334155;">${diagnosis}</p>
        </div>
      ` : ''}

      ${medicineRows ? `
        <table style="width: 100%; border-collapse: collapse; margin: 18px 0; font-size: 13px;">
          <thead>
            <tr style="background-color: #f1f5f9;">
              <th style="padding: 8px 10px; text-align: left; color: #334155;">Medicine</th>
              <th style="padding: 8px 10px; text-align: left; color: #334155;">Dosage</th>
              <th style="padding: 8px 10px; text-align: left; color: #334155;">Duration</th>
              <th style="padding: 8px 10px; text-align: left; color: #334155;">Start</th>
            </tr>
          </thead>
          <tbody>${medicineRows}</tbody>
        </table>
      ` : ''}

      ${advice ? `<p style="color: #334155; font-size: 14px; line-height: 1.6;"><strong>Doctor's advice:</strong> ${advice}</p>` : ''}
      ${followUpDate ? `<p style="color: #0f766e; font-size: 14px;"><strong>Recommended follow-up:</strong> ${followUpDate}</p>` : ''}

      <p style="color: #64748b; font-size: 12px; margin-top: 24px; border-top: 1px solid #f1f5f9; padding-top: 14px;">
        This prescription was issued during an emergency tele-consultation. Confirm with your pharmacist before starting any medication.
      </p>
    </div>
  `;

  logEmailToConsole('EMERGENCY_PRESCRIPTION_ISSUED', patientEmail, subject, {
    'Patient': patientName,
    'Doctor': `Dr. ${doctorName}`,
    'Diagnosis': diagnosis || '-',
    'Medicines': (medicines || []).map((m) => `${m.name} (${m.dosage})`).join(', ') || '-',
  });

  await dispatchEmail({
    from: '"CareFlow Clinical Records" <noreply@careflow.com>',
    to: patientEmail,
    subject,
    html,
  });
};

/**
 * Dispatched with the AI analysis of an uploaded medical report
 */
export const sendReportAnalysisEmail = async ({
  patientName,
  patientEmail,
  reportTitle,
  summary,
  recommendedSpecialty,
  urgency,
}) => {
  const subject = `CareFlow Report Analysis Ready: ${reportTitle}`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <div style="text-align: center; margin-bottom: 20px;">
        <h2 style="color: #0f766e; margin: 0;">careflow</h2>
        <p style="color: #64748b; font-size: 13px; margin: 4px 0 0;">Medical Report Analysis</p>
      </div>

      <p style="font-size: 15px; color: #1e293b;">Hello <strong>${patientName || 'Patient'}</strong>,</p>
      <p style="color: #475569; font-size: 14px; line-height: 1.6;">
        Your uploaded report <strong>${reportTitle}</strong> has been analysed.
      </p>

      <div style="background-color: #f8fafc; border-left: 4px solid #0f766e; padding: 14px 16px; margin: 18px 0; border-radius: 6px;">
        <p style="margin: 0 0 8px 0; font-size: 14px; color: #334155;">${summary || 'Analysis complete.'}</p>
        <p style="margin: 4px 0; font-size: 14px;"><strong>Specialist to consult:</strong> ${recommendedSpecialty || 'General Physician'}</p>
        <p style="margin: 4px 0; font-size: 14px;"><strong>Urgency:</strong> <span style="text-transform: uppercase; font-weight: 700; color: ${urgency === 'emergency' || urgency === 'high' ? '#dc2626' : '#0f766e'};">${urgency || 'moderate'}</span></p>
      </div>

      <p style="color: #64748b; font-size: 12px; border-top: 1px solid #f1f5f9; padding-top: 14px;">
        Open your CareFlow dashboard to read the full summary, precautions and abnormal markers. This analysis is advisory and not a diagnosis.
      </p>
    </div>
  `;

  logEmailToConsole('REPORT_ANALYSIS_READY', patientEmail, subject, {
    'Patient': patientName,
    'Report': reportTitle,
    'Specialist': recommendedSpecialty || 'General Physician',
    'Urgency': urgency || 'moderate',
  });

  await dispatchEmail({
    from: '"CareFlow Clinical AI" <noreply@careflow.com>',
    to: patientEmail,
    subject,
    html,
  });
};

/**
 * Dispatched 24 hours before a booked appointment
 */
export const sendAppointmentReminderEmail = async ({
  patientName,
  patientEmail,
  doctorName,
  specialization,
  date,
  time,
  reason,
  clinicCity,
}) => {
  const subject = `Reminder: Your appointment with Dr. ${doctorName} is tomorrow at ${time}`;
  const html = `
    <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px; background: #ffffff;">
      <div style="text-align: center; margin-bottom: 20px;">
        <h2 style="color: #0f766e; margin: 0;">careflow</h2>
        <span style="display: inline-block; background-color: #eff6ff; color: #1d4ed8; font-weight: bold; padding: 4px 12px; border-radius: 999px; margin-top: 8px; font-size: 12px;">
          APPOINTMENT TOMORROW
        </span>
      </div>

      <p style="font-size: 15px; color: #1e293b;">Hello <strong>${patientName || 'Patient'}</strong>,</p>
      <p style="color: #475569; font-size: 14px; line-height: 1.6;">
        This is a reminder that your consultation is scheduled for tomorrow.
      </p>

      <div style="background-color: #f0fdfa; border-left: 4px solid #0f766e; padding: 16px 20px; margin: 18px 0; border-radius: 6px;">
        <p style="margin: 4px 0; font-size: 14px;"><strong>Doctor:</strong> Dr. ${doctorName} (${specialization || 'General Medicine'})</p>
        <p style="margin: 4px 0; font-size: 14px;"><strong>Date:</strong> ${date}</p>
        <p style="margin: 4px 0; font-size: 14px;"><strong>Time Slot:</strong> ${time}</p>
        ${clinicCity ? `<p style="margin: 4px 0; font-size: 14px;"><strong>Location:</strong> ${clinicCity}</p>` : ''}
        ${reason ? `<p style="margin: 4px 0; font-size: 14px;"><strong>Reason:</strong> ${reason}</p>` : ''}
      </div>

      <p style="color: #475569; font-size: 13px; line-height: 1.6;">
        Please arrive 10 minutes early and carry any previous prescriptions, reports or prescriptions you want reviewed.
        If you need to reschedule, open your CareFlow dashboard before the slot time.
      </p>
    </div>
  `;

  logEmailToConsole('APPOINTMENT_REMINDER', patientEmail, subject, {
    'Patient': patientName,
    'Doctor': `Dr. ${doctorName}`,
    'Date': `${date} at ${time}`,
  });

  await dispatchEmail({
    from: '"CareFlow Care Team" <noreply@careflow.com>',
    to: patientEmail,
    subject,
    html,
  });
};


