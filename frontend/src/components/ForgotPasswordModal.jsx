import { useState, useEffect } from 'react';
import { KeyRound, Mail, Lock, CheckCircle, AlertCircle, X, ArrowRight, ArrowLeft, RefreshCw } from 'lucide-react';
import api from '../utils/api';
import './ForgotPasswordModal.css';

export default function ForgotPasswordModal({ isOpen, onClose, onPasswordResetSuccess, initialEmail = '' }) {
  const [step, setStep] = useState(1); // 1: Enter Email, 2: Enter OTP & New Password
  const [email, setEmail] = useState(initialEmail);
  const [otp, setOtp] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (initialEmail) setEmail(initialEmail);
  }, [initialEmail]);

  useEffect(() => {
    if (cooldown > 0) {
      const timer = setTimeout(() => setCooldown(cooldown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [cooldown]);

  if (!isOpen) return null;

  const handleSendOtp = async (e) => {
    if (e) e.preventDefault();
    setError('');
    setSuccessMsg('');
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanEmail) {
      setError('Please enter your registered email address.');
      return;
    }

    setLoading(true);
    try {
      const { data } = await api.post('/auth/forgot-password', { email: cleanEmail });
      setStep(2);
      setSuccessMsg(data.message || 'Verification code sent to your email.');
      setCooldown(45); // 45 seconds cooldown before allowing resend
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (!otp.trim()) {
      setError('Please enter the 6-digit verification code.');
      return;
    }

    if (!newPassword || newPassword.length < 6) {
      setError('New password must be at least 6 characters long.');
      return;
    }

    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setLoading(true);
    try {
      const { data } = await api.post('/auth/reset-password', {
        email: email.trim().toLowerCase(),
        otp: otp.trim(),
        newPassword,
        confirmPassword,
      });

      setSuccessMsg(data.message || 'Password reset successfully!');
      setTimeout(() => {
        if (onPasswordResetSuccess) {
          onPasswordResetSuccess(email.trim().toLowerCase());
        }
        onClose();
      }, 1500);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to reset password.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="forgot-modal-backdrop" onClick={onClose}>
      <div className="forgot-modal-card" onClick={(e) => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="forgot-modal-header">
          <div className="forgot-modal-icon">
            <KeyRound size={22} />
          </div>
          <button className="forgot-close-btn" onClick={onClose} disabled={loading}>
            <X size={18} />
          </button>
        </div>

        <div className="forgot-modal-title">
          <h2>{step === 1 ? 'Reset Your Password' : 'Enter Verification Code'}</h2>
          <p>
            {step === 1
              ? 'Enter the email address associated with your account and we will send you a one-time verification code.'
              : `Enter the 6-digit OTP sent to ${email} and set your new password.`}
          </p>
        </div>

        {error && (
          <div className="forgot-error-banner">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="forgot-success-banner">
            <CheckCircle size={16} />
            <span>{successMsg}</span>
          </div>
        )}

        {step === 1 ? (
          /* Step 1: Request OTP */
          <form onSubmit={handleSendOtp} className="forgot-form">
            <label className="forgot-label">
              Registered Email Address
              <div className="forgot-input-wrap">
                <Mail size={16} className="forgot-input-icon" />
                <input
                  type="email"
                  className="forgot-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  autoFocus
                  required
                />
              </div>
            </label>

            <button type="submit" className="button button-primary button-wide" disabled={loading}>
              {loading ? 'Verifying Account...' : 'Send Verification OTP'} <ArrowRight size={16} />
            </button>
          </form>
        ) : (
          /* Step 2: Enter OTP & Set New Password */
          <form onSubmit={handleResetPassword} className="forgot-form">
            <label className="forgot-label">
              6-Digit Verification Code (OTP)
              <input
                type="text"
                className="forgot-input forgot-otp-input"
                value={otp}
                onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="• • • • • •"
                maxLength="6"
                autoFocus
                required
              />
            </label>

            <div className="forgot-resend-row">
              <span className="text-muted">Didn't receive the code?</span>
              {cooldown > 0 ? (
                <span className="forgot-cooldown">Resend code in {cooldown}s</span>
              ) : (
                <button
                  type="button"
                  className="forgot-resend-btn"
                  onClick={handleSendOtp}
                  disabled={loading}
                >
                  <RefreshCw size={13} /> Resend OTP
                </button>
              )}
            </div>

            <label className="forgot-label">
              New Password
              <div className="forgot-input-wrap">
                <Lock size={16} className="forgot-input-icon" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="forgot-input"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  required
                />
                <button
                  type="button"
                  className="forgot-toggle-pw"
                  onClick={() => setShowPassword(!showPassword)}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </label>

            <label className="forgot-label">
              Confirm New Password
              <div className="forgot-input-wrap">
                <Lock size={16} className="forgot-input-icon" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  className="forgot-input"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter new password"
                  required
                />
              </div>
            </label>

            <div className="forgot-actions-row">
              <button
                type="button"
                className="button button-soft"
                onClick={() => {
                  setStep(1);
                  setError('');
                }}
                disabled={loading}
              >
                <ArrowLeft size={16} /> Back
              </button>

              <button
                type="submit"
                className="button button-primary"
                style={{ flex: 1 }}
                disabled={loading}
              >
                {loading ? 'Updating Password...' : 'Reset Password'} <CheckCircle size={16} />
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
