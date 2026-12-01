import { useState, useEffect } from 'react';
import {
  Zap, Calendar, Clock, Check, AlertTriangle, ShieldCheck,
  Send, Trash2, Plus, RefreshCw, Sparkles, Building, Stethoscope, HeartHandshake
} from 'lucide-react';
import api from '../utils/api';
import './EmergencyStyles.css';

// Doctors may waive an emergency fee within 24 hours of the call ending
const WAIVER_WINDOW_MS = 24 * 60 * 60 * 1000;

export default function DoctorWorkProfile({ onToast }) {
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [savingDuty, setSavingDuty] = useState(false);
  const [markingDate, setMarkingDate] = useState(false);
  const [dateToBlock, setDateToBlock] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [emergencyHistory, setEmergencyHistory] = useState([]);
  const [waiving, setWaiving] = useState('');

  const loadProfile = async () => {
    setLoading(true);
    setErrorMessage('');
    try {
      const { data } = await api.get('/doctors/profile/me');
      setProfile(data || {});
    } catch (err) {
      console.error('Failed to load doctor profile:', err);
      setErrorMessage('Could not load work profile.');
    } finally {
      setLoading(false);
    }
  };

  const loadEmergencyHistory = async () => {
    try {
      const { data } = await api.get('/emergency/history');
      setEmergencyHistory(Array.isArray(data) ? data.slice(0, 10) : []);
    } catch (err) {
      console.error('Failed to load emergency history:', err);
    }
  };

  useEffect(() => {
    loadProfile();
    loadEmergencyHistory();
  }, []);

  const canWaive = (call) =>
    call.paymentStatus === 'unpaid' &&
    call.endTime &&
    Date.now() - new Date(call.endTime).getTime() <= WAIVER_WINDOW_MS;

  const waiverDeadlineFor = (call) =>
    call.endTime ? new Date(new Date(call.endTime).getTime() + WAIVER_WINDOW_MS) : null;

  const handleWaiveFee = async (callId) => {
    setWaiving(callId);
    try {
      const { data } = await api.post(`/emergency/${callId}/waive`, {
        reason: 'Fee waived by doctor (within 24-hour window)',
      });
      if (onToast) onToast(data.message);
      loadEmergencyHistory();
    } catch (err) {
      if (onToast) onToast(err.response?.data?.message || 'Failed to waive fee.');
    } finally {
      setWaiving('');
    }
  };

  // Toggle Emergency Duty Enrollment
  const handleToggleEmergencyDuty = async (newVal) => {
    setSavingDuty(true);
    setStatusMessage('');
    setErrorMessage('');
    try {
      const { data } = await api.put('/doctors/profile/emergency-status', {
        emergencyDuty: newVal,
        isEmergencyActive: newVal ? profile?.isEmergencyActive : false,
      });
      setProfile((prev) => ({
        ...prev,
        emergencyDuty: data.emergencyDuty,
        isEmergencyActive: data.isEmergencyActive,
      }));
      if (onToast) onToast(data.message);
      setStatusMessage(data.message);
    } catch (err) {
      setErrorMessage(err.response?.data?.message || 'Failed to update emergency duty.');
    } finally {
      setSavingDuty(false);
    }
  };

  // Toggle Live Active/Inactive for emergency incoming calls
  const handleToggleActiveStatus = async (newActiveVal) => {
    setSavingDuty(true);
    setStatusMessage('');
    setErrorMessage('');
    try {
      const { data } = await api.put('/doctors/profile/emergency-status', {
        isEmergencyActive: newActiveVal,
      });
      setProfile((prev) => ({
        ...prev,
        isEmergencyActive: data.isEmergencyActive,
      }));
      if (onToast) onToast(data.message);
      setStatusMessage(data.message);
    } catch (err) {
      setErrorMessage(err.response?.data?.message || 'Failed to toggle active duty.');
    } finally {
      setSavingDuty(false);
    }
  };

  // Update Emergency Consultation Fee
  const handleUpdateEmergencyFee = async (feeVal) => {
    try {
      const { data } = await api.put('/doctors/profile/emergency-status', {
        emergencyFee: Number(feeVal),
      });
      setProfile((prev) => ({
        ...prev,
        emergencyFee: data.emergencyFee,
      }));
      if (onToast) onToast('Emergency consultation fee updated');
    } catch (err) {
      setErrorMessage(err.response?.data?.message || 'Failed to update fee.');
    }
  };

  // Mark Date as Unavailable (Triggers auto-shift of all appointments + email notifications)
  const handleMarkUnavailable = async (dateStr) => {
    if (!dateStr) return;
    setMarkingDate(true);
    setStatusMessage('');
    setErrorMessage('');

    try {
      const { data } = await api.post('/availability/unavailable', { date: dateStr });
      setProfile((prev) => ({
        ...prev,
        unavailableDates: data.unavailableDates,
      }));
      setDateToBlock('');
      if (onToast) onToast(data.message);
      setStatusMessage(data.message);
    } catch (err) {
      setErrorMessage(err.response?.data?.message || 'Failed to update unavailable date.');
    } finally {
      setMarkingDate(false);
    }
  };

  // Remove Unavailable Date (Restore availability)
  const handleRemoveUnavailableDate = async (dateStr) => {
    try {
      const { data } = await api.delete(`/availability/unavailable/${dateStr}`);
      setProfile((prev) => ({
        ...prev,
        unavailableDates: data.unavailableDates,
      }));
      if (onToast) onToast(`Availability restored for ${dateStr}`);
    } catch (err) {
      setErrorMessage(err.response?.data?.message || 'Failed to remove unavailable date.');
    }
  };

  const todayStr = new Date().toISOString().slice(0, 10);
  const tomorrowObj = new Date(Date.now() + 86400000);
  const tomorrowStr = tomorrowObj.toISOString().slice(0, 10);

  if (loading) {
    return <div className="page page-enter"><div className="empty-state">Loading work profile & duty schedule...</div></div>;
  }

  return (
    <div className="page page-enter doctor-work-profile">
      <div className="section-heading">
        <div>
          <span className="eyebrow">Clinical Practice Management</span>
          <h2>Doctor Work Profile & Duty Schedule</h2>
          <p>Configure emergency duty availability, live online status, and daily schedule management.</p>
        </div>
      </div>

      {statusMessage && (
        <div className="support-success" style={{ margin: '14px 0', padding: '12px 16px' }}>
          <Check size={18} /> {statusMessage}
        </div>
      )}

      {errorMessage && (
        <div className="auth-error" style={{ margin: '14px 0' }}>
          {errorMessage}
        </div>
      )}

      {/* ── SECTION 1: Emergency Duty & Live On-Call Status ─────────────── */}
      <section className="surface work-profile-card">
        <div className="work-profile-card-header">
          <div className="icon-badge-teal">
            <Zap size={22} color="#0f766e" />
          </div>
          <div>
            <h3>Emergency Duty & Live Consultation</h3>
            <p>Control whether you accept incoming urgent emergency video calls from patients</p>
          </div>
          <span className={profile?.isEmergencyActive ? 'pill-active-duty' : 'pill-inactive-duty'}>
            {profile?.isEmergencyActive ? '🟢 ON ACTIVE EMERGENCY DUTY' : '⚪ OFF DUTY'}
          </span>
        </div>

        {!profile?.emergencyDuty && (
          <div className="duty-setup-guide">
            <div className="guide-icon">
              <Zap size={28} color="#0f766e" />
            </div>
            <div className="guide-content">
              <h4>Welcome to Emergency Care!</h4>
              <p>To receive emergency video calls from patients, you need to:</p>
              <ol style={{ paddingLeft: '1.2rem', margin: '8px 0 0' }}>
                <li style={{ marginBottom: '4px' }}><strong>Enroll in Emergency Duty</strong> — Check the box below to join the Emergency Rapid Response Team</li>
                <li style={{ marginBottom: '4px' }}><strong>Go Active</strong> — Click "Active (Online)" when you're ready to accept live video calls</li>
              </ol>
              <p className="guide-note">Only enrolled, active doctors receive emergency call rings. Patients see you in the "Doctors Active on Emergency Duty" list when both are ON.</p>
            </div>
          </div>
        )}

        <div className="duty-controls-grid">
          {/* Step 1: Enrolled in Emergency Duty */}
          <div className="duty-control-item">
            <div className="duty-item-copy">
              <strong>Emergency Duty Enrollment</strong>
              <small>Enable your profile to be part of CareFlow's Emergency Rapid Response Team.</small>
            </div>
            <label className="switch-toggle">
              <input
                type="checkbox"
                checked={!!profile?.emergencyDuty}
                disabled={savingDuty}
                onChange={(e) => handleToggleEmergencyDuty(e.target.checked)}
              />
              <span className="slider round" />
            </label>
          </div>

          {/* Step 2: Live Active Status Switcher */}
          <div className="duty-control-item highlight-box">
            <div className="duty-item-copy">
              <strong>Live Emergency On-Call Status (Active / Inactive)</strong>
              <small>
                When <strong>Active</strong>, the system connects patients to your live video room instantly during emergencies.
                Switch to <strong>Inactive</strong> when you are away from your desk.
              </small>
            </div>
            <div className="status-toggle-buttons">
              <button
                type="button"
                className={`duty-status-btn ${profile?.isEmergencyActive ? 'btn-live-active' : ''}`}
                onClick={() => handleToggleActiveStatus(true)}
                disabled={savingDuty || !profile?.emergencyDuty}
              >
                <span className="green-pulsar" /> Active (Online)
              </button>
              <button
                type="button"
                className={`duty-status-btn ${!profile?.isEmergencyActive ? 'btn-live-inactive' : ''}`}
                onClick={() => handleToggleActiveStatus(false)}
                disabled={savingDuty}
              >
                Inactive (Offline)
              </button>
            </div>
          </div>

          {/* Step 3: Emergency Fee Setting */}
          <div className="duty-control-item">
            <div className="duty-item-copy">
              <strong>Emergency Consultation Fee (₹)</strong>
              <small>Billed to patient post-call for emergency triage.</small>
            </div>
            <div className="fee-input-wrap">
              <input
                type="number"
                className="form-input"
                style={{ width: '130px', fontWeight: 700 }}
                value={profile?.emergencyFee || 499}
                onChange={(e) => handleUpdateEmergencyFee(e.target.value)}
              />
            </div>
          </div>
        </div>
      </section>

      {/* ── SECTION 2: Day Availability & Auto-Reschedule System ────────── */}
      <section className="surface work-profile-card" style={{ marginTop: '24px' }}>
        <div className="work-profile-card-header">
          <div className="icon-badge-teal">
            <Calendar size={22} color="#0f766e" />
          </div>
          <div>
            <h3>Schedule Availability & Day Leave Management</h3>
            <p>
              Mark days when you are unavailable. If patients have booked appointments on that day,
              the system will <strong>automatically shift them to the next day</strong> and dispatch email notifications.
            </p>
          </div>
        </div>

        {/* Quick Actions */}
        <div className="schedule-quick-actions">
          <span style={{ fontSize: '13px', fontWeight: 600, color: '#334155' }}>Quick Mark:</span>
          <button
            type="button"
            className="button button-soft button-sm"
            disabled={markingDate || profile?.unavailableDates?.includes(todayStr)}
            onClick={() => handleMarkUnavailable(todayStr)}
          >
            Mark Today Unavailable ({todayStr})
          </button>
          <button
            type="button"
            className="button button-soft button-sm"
            disabled={markingDate || profile?.unavailableDates?.includes(tomorrowStr)}
            onClick={() => handleMarkUnavailable(tomorrowStr)}
          >
            Mark Tomorrow Unavailable ({tomorrowStr})
          </button>
        </div>

        {/* Custom Date Form */}
        <div className="mark-date-form">
          <label style={{ fontSize: '12px', fontWeight: 700, color: '#475569' }}>
            Select Specific Date to Mark Unavailable / On Leave:
          </label>
          <div className="mark-date-input-row">
            <input
              type="date"
              className="form-input"
              style={{ maxWidth: '220px' }}
              min={todayStr}
              value={dateToBlock}
              onChange={(e) => setDateToBlock(e.target.value)}
            />
            <button
              type="button"
              className="button button-primary"
              disabled={markingDate || !dateToBlock}
              onClick={() => handleMarkUnavailable(dateToBlock)}
            >
              <Plus size={16} /> {markingDate ? 'Shifting Bookings...' : 'Mark Unavailable & Shift Bookings'}
            </button>
          </div>
          <small className="text-muted" style={{ display: 'block', marginTop: '6px' }}>
            ℹ️ All patient bookings on this date will be automatically rescheduled forward, and automated email alerts will be sent to their inboxes.
          </small>
        </div>

        {/* Current Blocked Dates List */}
        <div className="blocked-dates-container">
          <h4>Currently Unavailable / Blocked Dates ({profile?.unavailableDates?.length || 0})</h4>
          {profile?.unavailableDates?.length > 0 ? (
            <div className="blocked-dates-chips">
              {profile.unavailableDates.map((d) => (
                <div className="blocked-date-chip" key={d}>
                  <Calendar size={13} color="#dc2626" />
                  <span>{d}</span>
                  <button
                    type="button"
                    title="Remove leave & restore availability"
                    onClick={() => handleRemoveUnavailableDate(d)}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-muted" style={{ fontSize: '13px', margin: '8px 0' }}>
              No blocked dates. You are available for bookings on your standard working days.
            </p>
          )}
        </div>
      </section>

      {/* ── SECTION 3: Emergency Call History & Fee Waiver (24h window) ──── */}
      <section className="surface work-profile-card" style={{ marginTop: '24px' }}>
        <div className="work-profile-card-header">
          <div className="icon-badge-teal">
            <HeartHandshake size={22} color="#0f766e" />
          </div>
          <div>
            <h3>Emergency Call History & Fee Waiver</h3>
            <p>
              Calls connected under <strong>60 seconds</strong>, or dropped due to call interference, are automatically free.
              You can also <strong>waive an unpaid emergency fee</strong> for a patient within <strong>24 hours</strong> of the call ending.
            </p>
          </div>
        </div>

        {emergencyHistory.length > 0 ? (
          <div className="patient-table emergency-history-table">
            <div className="table-header">
              <span>Patient</span>
              <span>Date & Time</span>
              <span>Connected</span>
              <span>Fee</span>
              <span>Status</span>
              <span>Action</span>
            </div>
            {emergencyHistory.map((call) => {
              const deadline = waiverDeadlineFor(call);
              const waivable = canWaive(call);
              return (
                <div className="table-row" key={call._id}>
                  <div>
                    <b>{call.patientId?.name || 'Patient'}</b>
                    <small style={{ display: 'block', color: '#64748b' }}>{call.patientId?.email || ''}</small>
                  </div>
                  <div>
                    <span>{new Date(call.createdAt).toLocaleDateString('en-IN')}</span>
                    <small style={{ display: 'block', color: '#94a3b8' }}>
                      {new Date(call.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </small>
                  </div>
                  <span>
                    {call.connectedDurationSeconds
                      ? `${Math.floor(call.connectedDurationSeconds / 60)}m ${call.connectedDurationSeconds % 60}s`
                      : '—'}
                  </span>
                  <span><strong>₹{call.emergencyFee || 499}</strong></span>
                  <div>
                    {call.paymentStatus === 'paid' ? (
                      <span className="emg-paid-badge">
                        <Check size={13} /> Paid
                      </span>
                    ) : call.paymentStatus === 'waived' ? (
                      <span className="emg-paid-badge">
                        <HeartHandshake size={13} /> Waived
                      </span>
                    ) : (
                      <span className="emg-unpaid-badge">
                        <AlertTriangle size={13} /> Unpaid
                      </span>
                    )}
                    {call.waiverReason && (
                      <small style={{ display: 'block', color: '#64748b', marginTop: '2px' }}>{call.waiverReason}</small>
                    )}
                  </div>
                  <div>
                    {waivable ? (
                      <button
                        type="button"
                        className="button button-soft button-sm"
                        disabled={waiving === String(call._id)}
                        onClick={() => handleWaiveFee(call._id)}
                        title={deadline ? `Waiver allowed until ${deadline.toLocaleString('en-IN')}` : undefined}
                      >
                        {waiving === String(call._id) ? 'Waiving...' : 'Waive Fee'}
                      </button>
                    ) : call.paymentStatus === 'unpaid' ? (
                      <small style={{ color: '#94a3b8', fontSize: '11px' }}>
                        24h waiver window closed
                      </small>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-muted" style={{ fontSize: '13px', margin: '12px 0' }}>
            No emergency consultations recorded yet.
          </p>
        )}
      </section>
    </div>
  );
}
