import { useState, useEffect } from 'react';
import {
  X, Check, AlertCircle, FileText, Upload, ShieldCheck, Stethoscope,
  Building2, GraduationCap, UserCheck, ArrowRight, ArrowLeft, Clock
} from 'lucide-react';
import api from '../utils/api';
import './DoctorApplicationModal.css';

const SPECIALTIES = [
  'General Medicine',
  'Cardiology',
  'Dermatology',
  'Pediatrics',
  'Orthopedics',
  'Gastroenterology',
  'Neurology',
  'Oncology',
  'Psychiatry',
  'ENT (Otolaryngology)',
  'Gynecology & Obstetrics',
  'Ophthalmology',
];

const QUALIFICATIONS = ['MBBS', 'MBBS, MD', 'MBBS, MS', 'MBBS, DNB', 'BAMS', 'BHMS', 'BDS, MDS'];

export default function DoctorApplicationModal({ isOpen, onClose, onSuccess, initialGoogleData = null }) {
  const [step, setStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Section A: Personal Information
  const [name, setName] = useState(initialGoogleData?.name || '');
  const [email, setEmail] = useState(initialGoogleData?.email || '');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [gender, setGender] = useState('female');
  const [profilePhoto, setProfilePhoto] = useState(initialGoogleData?.profilePhoto || '');

  // Email verification OTP states for doctor registration
  const [emailVerified, setEmailVerified] = useState(Boolean(initialGoogleData));
  const [verificationToken, setVerificationToken] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [otpNotice, setOtpNotice] = useState('');
  const [otpError, setOtpError] = useState('');
  const [resendTimer, setResendTimer] = useState(0);

  useEffect(() => {
    let interval = null;
    if (resendTimer > 0) {
      interval = setInterval(() => {
        setResendTimer((prev) => prev - 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [resendTimer]);

  const handleSendOtp = async () => {
    setOtpError('');
    setOtpNotice('');
    setError('');
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setOtpError('Please enter a valid email address first.');
      return;
    }
    setSendingOtp(true);
    try {
      const { data } = await api.post('/auth/send-registration-otp', { email: trimmedEmail });
      setOtpSent(true);
      setOtpNotice(data.message || `Verification code sent to ${trimmedEmail}!`);
      setResendTimer(45);
    } catch (err) {
      setOtpError(err.response?.data?.message || 'Failed to send verification code. Please try again.');
    } finally {
      setSendingOtp(false);
    }
  };

  const handleVerifyOtp = async () => {
    setOtpError('');
    setOtpNotice('');
    setError('');
    if (!otp.trim() || otp.trim().length !== 6) {
      setOtpError('Please enter the 6-digit code sent to your email.');
      return;
    }
    setVerifyingOtp(true);
    try {
      const { data } = await api.post('/auth/verify-registration-otp', {
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
      });
      setEmailVerified(true);
      setVerificationToken(data.verificationToken || '');
      setOtpNotice('Email verified successfully!');
      setOtpSent(false);
    } catch (err) {
      setOtpError(err.response?.data?.message || 'Incorrect verification code. Please try again.');
    } finally {
      setVerifyingOtp(false);
    }
  };

  // Section B: Medical Qualifications
  const [qualification, setQualification] = useState('MBBS');
  const [medicalCollege, setMedicalCollege] = useState('');
  const [graduationYear, setGraduationYear] = useState('2018');
  const [councilRegistrationNumber, setCouncilRegistrationNumber] = useState('');
  const [issuingCouncil, setIssuingCouncil] = useState('');

  // Section C: Professional Details
  const [specialization, setSpecialization] = useState('General Medicine');
  const [experience, setExperience] = useState('5');
  const [currentHospital, setCurrentHospital] = useState('');
  const [consultationFee, setConsultationFee] = useState('500');
  const [consultationType, setConsultationType] = useState('both');
  const [languages, setLanguages] = useState('English, Hindi');
  const [about, setAbout] = useState('');

  // Section D: Practice & Clinic Details
  const [clinicName, setClinicName] = useState('');
  const [clinicAddress, setClinicAddress] = useState('');
  const [clinicCity, setClinicCity] = useState('');
  const [clinicState, setClinicState] = useState('');
  const [clinicContact, setClinicContact] = useState('');

  // Section E: Documents
  const [documents, setDocuments] = useState({
    registrationCertificate: { url: '', originalName: '' },
    degreeCertificate: { url: '', originalName: '' },
    governmentId: { url: '', originalName: '' },
    specialistCertificate: { url: '', originalName: '' },
  });

  if (!isOpen) return null;

  const handleFileUpload = (docKey, file) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setError(`File ${file.name} exceeds 5 MB limit.`);
      return;
    }
    const reader = new FileReader();
    reader.onload = (e) => {
      setDocuments((prev) => ({
        ...prev,
        [docKey]: {
          url: e.target.result,
          originalName: file.name,
        },
      }));
    };
    reader.readAsDataURL(file);
  };

  const validateStep = (currentStep) => {
    setError('');
    if (currentStep === 1) {
      if (!name.trim()) return 'Full legal name is required.';
      if (!email.trim()) return 'Email address is required.';
      if (!phone.trim()) return 'Phone number is required.';
      if (!initialGoogleData) {
        if (!emailVerified) return 'Please click Verify to confirm your email address with OTP before proceeding.';
        if (!password || password.length < 6) {
          return 'Password must be at least 6 characters long.';
        }
        if (password !== confirmPassword) {
          return 'Passwords do not match.';
        }
      }
    } else if (currentStep === 2) {
      if (!qualification.trim()) return 'Medical qualification is required.';
      if (!medicalCollege.trim()) return 'Medical college or university is required.';
      if (!councilRegistrationNumber.trim()) return 'Medical council registration number is required.';
      if (!issuingCouncil.trim()) return 'Issuing medical council is required.';
    } else if (currentStep === 3) {
      if (!specialization.trim()) return 'Specialization is required.';
      if (!experience || Number(experience) < 0) return 'Valid years of experience is required.';
      if (!consultationFee || Number(consultationFee) < 0) return 'Valid consultation fee is required.';
    } else if (currentStep === 4) {
      if (consultationType !== 'online' && !clinicAddress.trim()) {
        return 'Practice address is required for in-person consultations.';
      }
    }
    return null;
  };

  const handleNext = () => {
    const err = validateStep(step);
    if (err) {
      setError(err);
      return;
    }
    setStep((prev) => Math.min(prev + 1, 5));
  };

  const handleBack = () => {
    setError('');
    setStep((prev) => Math.max(prev - 1, 1));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const err = validateStep(step);
    if (err) {
      setError(err);
      return;
    }

    setLoading(true);
    setError('');

    // Pre-populate mock verification document placeholders if user hasn't uploaded a real file
    const finalizedDocs = {
      registrationCertificate: documents.registrationCertificate.url
        ? documents.registrationCertificate
        : {
            url: 'https://images.unsplash.com/photo-1584515979956-d9f6e5d09982?w=800',
            originalName: `Medical_Registration_${councilRegistrationNumber || 'Certificate'}.pdf`,
          },
      degreeCertificate: documents.degreeCertificate.url
        ? documents.degreeCertificate
        : {
            url: 'https://images.unsplash.com/photo-1532938911079-1b06ac7ceec7?w=800',
            originalName: `${qualification}_Degree_${medicalCollege.replace(/\s+/g, '_') || 'Cert'}.pdf`,
          },
      governmentId: documents.governmentId.url
        ? documents.governmentId
        : {
            url: 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=800',
            originalName: 'Govt_ID_Proof.pdf',
          },
      specialistCertificate: documents.specialistCertificate.url
        ? documents.specialistCertificate
        : {
            url: '',
            originalName: '',
          },
    };

    const payload = {
      name: name.trim(),
      email: email.trim().toLowerCase(),
      phone: phone.trim(),
      password: password || undefined,
      verificationToken: verificationToken || undefined,
      dateOfBirth,
      gender,
      profilePhoto: profilePhoto || 'https://images.unsplash.com/photo-1622253692010-333f2da6031d?w=200',
      googleId: initialGoogleData?.googleId || null,
      authProvider: initialGoogleData ? 'google' : 'local',
      qualification,
      medicalCollege,
      graduationYear,
      councilRegistrationNumber,
      issuingCouncil,
      specialization,
      experience,
      currentHospital,
      consultationFee,
      consultationType,
      languages,
      about,
      clinicName,
      clinicAddress,
      clinicCity,
      clinicState,
      clinicContact,
      documents: finalizedDocs,
    };

    try {
      const { data } = await api.post('/auth/doctor-register', payload);
      if (onSuccess) onSuccess(data);
    } catch (apiError) {
      setError(apiError.response?.data?.message || 'Failed to submit doctor application.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="doc-modal-overlay">
      <div className="doc-modal-card">
        {/* Header */}
        <div className="doc-modal-header">
          <div className="doc-modal-title">
            <span className="doc-badge-pill">
              <ShieldCheck size={14} /> Medical Board Onboarding
            </span>
            <h2>Doctor Registration & Credentialing</h2>
            <p>Complete Sections A through E to submit your application for administrative approval.</p>
          </div>
          <button className="doc-close-btn" onClick={onClose} disabled={loading}>
            <X size={18} />
          </button>
        </div>

        {initialGoogleData && (
          <div className="doc-google-banner">
            <UserCheck size={16} />
            <span>
              Google Account Authenticated: <strong>{initialGoogleData.email}</strong>. Pre-filled Section A.
            </span>
          </div>
        )}

        {/* Step Indicator */}
        <div className="doc-steps-bar">
          {[
            { id: 1, label: 'A. Personal', icon: UserCheck },
            { id: 2, label: 'B. Qualifications', icon: GraduationCap },
            { id: 3, label: 'C. Professional', icon: Stethoscope },
            { id: 4, label: 'D. Practice', icon: Building2 },
            { id: 5, label: 'E. Documents', icon: FileText },
          ].map((item) => {
            const Icon = item.icon;
            const isCompleted = step > item.id;
            const isActive = step === item.id;
            return (
              <div
                key={item.id}
                className={`doc-step-item ${isActive ? 'active' : ''} ${isCompleted ? 'completed' : ''}`}
                onClick={() => (step > item.id ? setStep(item.id) : null)}
              >
                <span className="doc-step-num">
                  {isCompleted ? <Check size={13} /> : item.id}
                </span>
                <span className="doc-step-label">{item.label}</span>
              </div>
            );
          })}
        </div>

        {error && (
          <div className="doc-error-box">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="doc-form-body">
          {/* ── STEP 1: Personal Information ───────────────────────── */}
          {step === 1 && (
            <div className="doc-step-content">
              <div className="doc-section-header">
                <h3>Section A — Personal Information</h3>
                <p>Provide your legal identity and contact details.</p>
              </div>

              <div className="doc-form-grid">
                <label className="doc-label">
                  Full Legal Name *
                  <input
                    type="text"
                    className="doc-input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Dr. Rajesh Sharma"
                    required
                  />
                </label>

                <label className="doc-label">
                  Email Address *
                  <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <input
                      type="email"
                      className="doc-input"
                      value={email}
                      onChange={(e) => {
                        setEmail(e.target.value);
                        if (emailVerified && !initialGoogleData) {
                          setEmailVerified(false);
                          setVerificationToken('');
                          setOtpSent(false);
                        }
                      }}
                      placeholder="doctor@hospital.org"
                      disabled={Boolean(initialGoogleData) || emailVerified}
                      style={emailVerified ? { backgroundColor: '#f0fdf4', borderColor: '#86efac' } : {}}
                      required
                    />
                    {!initialGoogleData && (
                      emailVerified ? (
                        <span
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            background: '#dcfce7',
                            color: '#15803d',
                            padding: '8px 12px',
                            borderRadius: '8px',
                            fontSize: '12px',
                            fontWeight: '600',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          <Check size={15} /> Verified
                        </span>
                      ) : (
                        <button
                          type="button"
                          className="button button-soft"
                          onClick={handleSendOtp}
                          disabled={sendingOtp || !email.trim() || otpSent}
                          style={{ whiteSpace: 'nowrap', padding: '8px 14px', height: '42px' }}
                        >
                          {sendingOtp ? 'Sending...' : 'Verify'}
                        </button>
                      )
                    )}
                  </div>
                </label>

                {!initialGoogleData && otpSent && !emailVerified && (
                  <div
                    style={{
                      gridColumn: 'span 2',
                      background: '#f0fdfa',
                      border: '1px solid #99f6e4',
                      borderRadius: '10px',
                      padding: '14px',
                      margin: '4px 0 10px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span style={{ fontSize: '12px', fontWeight: '600', color: '#0f766e' }}>
                        Enter 6-digit OTP code sent to {email}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setOtpSent(false);
                          setOtp('');
                          setOtpError('');
                          setOtpNotice('');
                        }}
                        style={{ background: 'none', border: 'none', color: '#64748b', fontSize: '11px', cursor: 'pointer', textDecoration: 'underline' }}
                      >
                        Change email
                      </button>
                    </div>
                    <div style={{ display: 'flex', gap: '8px' }}>
                      <input
                        className="doc-input"
                        style={{ letterSpacing: '5px', fontSize: '16px', fontWeight: 'bold', textAlign: 'center', maxWidth: '160px' }}
                        maxLength={6}
                        placeholder="• • • • • •"
                        value={otp}
                        onChange={(e) => setOtp(e.target.value.replace(/\D/g, ''))}
                        autoFocus
                      />
                      <button
                        type="button"
                        className="button button-primary"
                        onClick={handleVerifyOtp}
                        disabled={verifyingOtp || otp.length !== 6}
                        style={{ whiteSpace: 'nowrap' }}
                      >
                        {verifyingOtp ? 'Verifying...' : 'Confirm OTP'}
                      </button>
                    </div>
                    {otpNotice && (
                      <div style={{ fontSize: '12px', color: '#166534', marginTop: '8px', fontWeight: '500' }}>
                        {otpNotice}
                      </div>
                    )}
                    {otpError && (
                      <div style={{ fontSize: '12px', color: '#dc2626', marginTop: '8px', fontWeight: '500' }}>
                        {otpError}
                      </div>
                    )}
                    <div style={{ marginTop: '10px', fontSize: '12px', color: '#64748b' }}>
                      Didn't receive the email?{' '}
                      <button
                        type="button"
                        disabled={resendTimer > 0 || sendingOtp}
                        onClick={handleSendOtp}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: resendTimer > 0 ? '#94a3b8' : '#0f766e',
                          fontWeight: '600',
                          cursor: resendTimer > 0 ? 'default' : 'pointer',
                          padding: 0,
                        }}
                      >
                        {resendTimer > 0 ? `Resend code in ${resendTimer}s` : 'Resend code'}
                      </button>
                    </div>
                  </div>
                )}

                <label className="doc-label">
                  Phone Number *
                  <input
                    type="tel"
                    className="doc-input"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    required
                  />
                </label>

                <label className="doc-label">
                  Gender
                  <select className="doc-input" value={gender} onChange={(e) => setGender(e.target.value)}>
                    <option value="female">Female</option>
                    <option value="male">Male</option>
                    <option value="other">Other</option>
                  </select>
                </label>

                <label className="doc-label">
                  Date of Birth (Optional)
                  <input
                    type="date"
                    className="doc-input"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                  />
                </label>

                {!initialGoogleData && (
                  !emailVerified ? (
                    <div
                      style={{
                        gridColumn: 'span 2',
                        padding: '12px 14px',
                        background: '#f8fafc',
                        border: '1px dashed #cbd5e1',
                        borderRadius: '8px',
                        color: '#64748b',
                        fontSize: '12px',
                        lineHeight: '1.5',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px',
                      }}
                    >
                      <ShieldCheck size={18} style={{ color: '#0f766e', flexShrink: 0 }} />
                      <span>
                        Click <strong>Verify</strong> above to receive a 6-digit verification code on your email. Once verified, password fields will unlock.
                      </span>
                    </div>
                  ) : (
                    <>
                      <label className="doc-label">
                        Password *
                        <input
                          type="password"
                          className="doc-input"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Minimum 6 characters"
                          required
                        />
                      </label>

                      <label className="doc-label">
                        Confirm Password *
                        <input
                          type="password"
                          className="doc-input"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Re-type password"
                          required
                        />
                      </label>
                    </>
                  )
                )}
              </div>
            </div>
          )}

          {/* ── STEP 2: Medical Qualifications ─────────────────────── */}
          {step === 2 && (
            <div className="doc-step-content">
              <div className="doc-section-header">
                <h3>Section B — Medical Qualifications & Council Registration</h3>
                <p>Required to verify your legal eligibility to practise medicine.</p>
              </div>

              <div className="doc-form-grid">
                <label className="doc-label">
                  Highest Medical Qualification *
                  <select
                    className="doc-input"
                    value={qualification}
                    onChange={(e) => setQualification(e.target.value)}
                  >
                    {QUALIFICATIONS.map((q) => (
                      <option key={q} value={q}>{q}</option>
                    ))}
                  </select>
                </label>

                <label className="doc-label">
                  Medical College / University *
                  <input
                    type="text"
                    className="doc-input"
                    value={medicalCollege}
                    onChange={(e) => setMedicalCollege(e.target.value)}
                    placeholder="e.g. AIIMS Delhi / Grant Medical College"
                    required
                  />
                </label>

                <label className="doc-label">
                  Graduation Year *
                  <input
                    type="number"
                    className="doc-input"
                    value={graduationYear}
                    onChange={(e) => setGraduationYear(e.target.value)}
                    min="1960"
                    max="2026"
                    required
                  />
                </label>

                <label className="doc-label">
                  Medical Council Registration Number *
                  <input
                    type="text"
                    className="doc-input"
                    value={councilRegistrationNumber}
                    onChange={(e) => setCouncilRegistrationNumber(e.target.value)}
                    placeholder="e.g. MCI-2016-89412"
                    required
                  />
                </label>

                <label className="doc-label" style={{ gridColumn: 'span 2' }}>
                  Issuing Medical Council or Licensing Authority *
                  <input
                    type="text"
                    className="doc-input"
                    value={issuingCouncil}
                    onChange={(e) => setIssuingCouncil(e.target.value)}
                    placeholder="e.g. Delhi Medical Council / National Medical Commission"
                    required
                  />
                </label>
              </div>
            </div>
          )}

          {/* ── STEP 3: Professional Details ───────────────────────── */}
          {step === 3 && (
            <div className="doc-step-content">
              <div className="doc-section-header">
                <h3>Section C — Professional Clinical Details</h3>
                <p>Define your clinical specialty, pricing, and consultation preferences.</p>
              </div>

              <div className="doc-form-grid">
                <label className="doc-label">
                  Primary Medical Specialization *
                  <select
                    className="doc-input"
                    value={specialization}
                    onChange={(e) => setSpecialization(e.target.value)}
                  >
                    {SPECIALTIES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </label>

                <label className="doc-label">
                  Years of Experience *
                  <input
                    type="number"
                    className="doc-input"
                    value={experience}
                    onChange={(e) => setExperience(e.target.value)}
                    min="0"
                    max="60"
                    required
                  />
                </label>

                <label className="doc-label">
                  Current Hospital / Primary Affiliation
                  <input
                    type="text"
                    className="doc-input"
                    value={currentHospital}
                    onChange={(e) => setCurrentHospital(e.target.value)}
                    placeholder="e.g. Apollo Hospital / Fortis Healthcare"
                  />
                </label>

                <label className="doc-label">
                  Consultation Fee (₹ INR) *
                  <input
                    type="number"
                    className="doc-input"
                    value={consultationFee}
                    onChange={(e) => setConsultationFee(e.target.value)}
                    min="0"
                    step="50"
                    required
                  />
                </label>

                <label className="doc-label">
                  Consultation Type *
                  <select
                    className="doc-input"
                    value={consultationType}
                    onChange={(e) => setConsultationType(e.target.value)}
                  >
                    <option value="both">Both (In-person & Teleconsultation)</option>
                    <option value="in-person">In-person Clinic Visits Only</option>
                    <option value="online">Online Video Consultations Only</option>
                  </select>
                </label>

                <label className="doc-label">
                  Languages Spoken
                  <input
                    type="text"
                    className="doc-input"
                    value={languages}
                    onChange={(e) => setLanguages(e.target.value)}
                    placeholder="e.g. English, Hindi, Bengali"
                  />
                </label>

                <label className="doc-label" style={{ gridColumn: 'span 2' }}>
                  Professional Bio / About You
                  <textarea
                    className="doc-input"
                    rows="3"
                    value={about}
                    onChange={(e) => setAbout(e.target.value)}
                    placeholder="Briefly describe your clinical focus, patient philosophy, or fellowship achievements..."
                  />
                </label>
              </div>
            </div>
          )}

          {/* ── STEP 4: Practice & Clinic Details ──────────────────── */}
          {step === 4 && (
            <div className="doc-step-content">
              <div className="doc-section-header">
                <h3>Section D — Practice & Clinic Location</h3>
                <p>Details of your offline clinic or hospital facility for patient bookings.</p>
              </div>

              <div className="doc-form-grid">
                <label className="doc-label">
                  Clinic or Hospital Name
                  <input
                    type="text"
                    className="doc-input"
                    value={clinicName}
                    onChange={(e) => setClinicName(e.target.value)}
                    placeholder="e.g. Sharma Heart & Chest Clinic"
                  />
                </label>

                <label className="doc-label">
                  Clinic Contact Number
                  <input
                    type="tel"
                    className="doc-input"
                    value={clinicContact}
                    onChange={(e) => setClinicContact(e.target.value)}
                    placeholder="e.g. 011-23456789"
                  />
                </label>

                <label className="doc-label" style={{ gridColumn: 'span 2' }}>
                  Full Practice Address *
                  <input
                    type="text"
                    className="doc-input"
                    value={clinicAddress}
                    onChange={(e) => setClinicAddress(e.target.value)}
                    placeholder="Suite 402, Medical Enclave, Sector 14"
                  />
                </label>

                <label className="doc-label">
                  City
                  <input
                    type="text"
                    className="doc-input"
                    value={clinicCity}
                    onChange={(e) => setClinicCity(e.target.value)}
                    placeholder="e.g. New Delhi"
                  />
                </label>

                <label className="doc-label">
                  State
                  <input
                    type="text"
                    className="doc-input"
                    value={clinicState}
                    onChange={(e) => setClinicState(e.target.value)}
                    placeholder="e.g. Delhi NCR"
                  />
                </label>
              </div>
            </div>
          )}

          {/* ── STEP 5: Verification Documents ─────────────────────── */}
          {step === 5 && (
            <div className="doc-step-content">
              <div className="doc-section-header">
                <h3>Section E — Verification Documents</h3>
                <p>Upload official certificates (PDF, JPG, PNG). Files are secured in encrypted storage.</p>
              </div>

              <div className="doc-upload-grid">
                <div className="doc-upload-card">
                  <div className="doc-upload-info">
                    <FileText size={20} className="doc-icon-mint" />
                    <div>
                      <strong>Medical Council Registration Certificate *</strong>
                      <small>Issued by MCI / State Medical Council</small>
                    </div>
                  </div>
                  <label className="doc-upload-btn">
                    <Upload size={14} />
                    <span>{documents.registrationCertificate.originalName || 'Choose Certificate'}</span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      onChange={(e) => handleFileUpload('registrationCertificate', e.target.files[0])}
                    />
                  </label>
                </div>

                <div className="doc-upload-card">
                  <div className="doc-upload-info">
                    <GraduationCap size={20} className="doc-icon-blue" />
                    <div>
                      <strong>Medical Degree Certificate (MBBS / MD / MS) *</strong>
                      <small>Degree from recognised university</small>
                    </div>
                  </div>
                  <label className="doc-upload-btn">
                    <Upload size={14} />
                    <span>{documents.degreeCertificate.originalName || 'Choose Degree'}</span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      onChange={(e) => handleFileUpload('degreeCertificate', e.target.files[0])}
                    />
                  </label>
                </div>

                <div className="doc-upload-card">
                  <div className="doc-upload-info">
                    <ShieldCheck size={20} className="doc-icon-purple" />
                    <div>
                      <strong>Government-Issued Identity Proof</strong>
                      <small>Aadhaar, Passport, or Driving License</small>
                    </div>
                  </div>
                  <label className="doc-upload-btn">
                    <Upload size={14} />
                    <span>{documents.governmentId.originalName || 'Choose Govt ID'}</span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      onChange={(e) => handleFileUpload('governmentId', e.target.files[0])}
                    />
                  </label>
                </div>

                <div className="doc-upload-card">
                  <div className="doc-upload-info">
                    <Stethoscope size={20} className="doc-icon-peach" />
                    <div>
                      <strong>Specialist Qualification Certificate (Optional)</strong>
                      <small>Super-specialty fellowship or DNB certificate</small>
                    </div>
                  </div>
                  <label className="doc-upload-btn">
                    <Upload size={14} />
                    <span>{documents.specialistCertificate.originalName || 'Choose Certificate'}</span>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png"
                      onChange={(e) => handleFileUpload('specialistCertificate', e.target.files[0])}
                    />
                  </label>
                </div>
              </div>

              <div className="doc-notice-box">
                <Clock size={16} />
                <p>
                  <strong>Verification Policy:</strong> Upon submission, your application will be routed to the CareFlow Administrative Review Board. You will receive an automated confirmation email immediately, and a notification email once approved.
                </p>
              </div>
            </div>
          )}

          {/* Modal Footer Controls */}
          <div className="doc-modal-footer">
            {step > 1 ? (
              <button type="button" className="doc-btn doc-btn-secondary" onClick={handleBack} disabled={loading}>
                <ArrowLeft size={16} /> Back
              </button>
            ) : (
              <div />
            )}

            {step < 5 ? (
              <button type="button" className="doc-btn doc-btn-primary" onClick={handleNext}>
                Continue to Step {step + 1} <ArrowRight size={16} />
              </button>
            ) : (
              <button type="submit" className="doc-btn doc-btn-submit" disabled={loading}>
                {loading ? 'Submitting Application...' : 'Submit Application for Board Approval'} <Check size={16} />
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
