import { useState, useEffect, useCallback, useRef } from 'react';
import {
  Zap, Video, ShieldCheck, AlertCircle, PhoneCall,
  Clock, CheckCircle, CreditCard, Ambulance, RefreshCw, ListOrdered, Star
} from 'lucide-react';
import api from '../utils/api';
import EmergencyVideoCallModal from './EmergencyVideoCallModal';
import EmergencyPayDueModal from './EmergencyPayDueModal';
import ReviewModal from './ReviewModal';
import CallDiagnosticsPanel from './CallDiagnosticsPanel';
import './EmergencyStyles.css';
import './CareAddons.css';

export default function EmergencyCarePage({ navigate }) {
  const [activeDoctors, setActiveDoctors] = useState([]);
  const [patientStatus, setPatientStatus] = useState({ hasDue: false, dueAmount: 0, dueCall: null });
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);
  const [startingCall, setStartingCall] = useState(false);
  const [activeCallSession, setActiveCallSession] = useState(null);
  const [showPayDueModal, setShowPayDueModal] = useState(false);
  const [error, setError] = useState('');
  const [queueSession, setQueueSession] = useState(null);
  const [reviewTarget, setReviewTarget] = useState(null);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const leftQueueCallIdsRef = useRef(new Set());

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [docRes, statusRes, histRes] = await Promise.all([
        api.get('/emergency/active-doctors'),
        api.get('/emergency/patient-status'),
        api.get('/emergency/history'),
      ]);
      setActiveDoctors(docRes.data?.doctors || []);
      setPatientStatus(statusRes.data || { hasDue: false, dueAmount: 0, dueCall: null });
      setHistory(Array.isArray(histRes.data) ? histRes.data : []);
    } catch (err) {
      console.error('Failed to load emergency details:', err);
      setError('Unable to fetch live emergency status. Please check your connection.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
    const interval = setInterval(loadData, 10000);
    return () => clearInterval(interval);
  }, [loadData]);

  // ── Queue polling: when a doctor frees up, connect automatically ──────
  useEffect(() => {
    if (!queueSession?.callId) return undefined;

    let cancelled = false;

    const poll = async () => {
      const currentCallId = String(queueSession.callId);
      if (leftQueueCallIdsRef.current.has(currentCallId)) return;
      try {
        const { data } = await api.get(`/emergency/queue/${currentCallId}`);
        if (cancelled || leftQueueCallIdsRef.current.has(currentCallId)) return;

        if (data.status === 'queued') {
          setQueueSession((prev) => ({ ...prev, position: data.queuePosition, urgency: data.triageUrgency }));
        } else if (data.status === 'cancelled') {
          setQueueSession(null);
          setError(data.message || 'This emergency request was closed.');
          loadData();
        } else if (data.assignedDoctor) {
          setQueueSession(null);
          setActiveCallSession({
            callId: data.callId,
            doctor: data.assignedDoctor,
            emergencyFee: data.emergencyFee || 499,
          });
          loadData();
        }
      } catch (err) {
        if (!cancelled) {
          setQueueSession(null);
          setError(err.response?.data?.message || 'Could not reach the emergency queue.');
        }
      }
    };

    poll();
    const timer = setInterval(poll, 4000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [queueSession?.callId, loadData]);

  const handleStartEmergencyCall = async (doctorId = null) => {
    setError('');

    if (patientStatus.hasDue) {
      setShowPayDueModal(true);
      return;
    }

    setStartingCall(true);
    try {
      const { data } = await api.post('/emergency/start-call', {
        doctorId,
        symptoms: 'Urgent emergency consultation requested by patient',
      });

      if (data.status === 'queued') {
        setQueueSession({
          callId: data.callId,
          position: data.queuePosition,
          urgency: data.triageUrgency,
          message: data.message,
        });
      } else {
        setActiveCallSession({
          callId: data.callId,
          doctor: data.doctor,
          emergencyFee: data.emergencyFee || 499,
        });
      }
    } catch (err) {
      const msg = err.response?.data?.message || 'Failed to connect to an emergency doctor.';
      if (err.response?.status === 402) {
        setShowPayDueModal(true);
      } else {
        setError(msg);
      }
    } finally {
      setStartingCall(false);
    }
  };

  const openReviewFor = (call) => {
    if (!call.doctorId?._id) return;
    setReviewTarget({
      doctorId: call.doctorId._id,
      doctorName: call.doctorId?.userId?.name ? `Dr. ${call.doctorId.userId.name}` : 'Emergency Doctor',
      type: 'emergency',
      consultationId: call._id,
    });
  };

  return (
    <div className="page page-enter emergency-care-page">
      {/* Header */}
      <div className="emergency-hero-banner">
        <div className="emergency-hero-copy">
          <span className="emergency-pulse-badge">
            <span className="red-beacon" /> 24x7 DIRECT TELE-TRIAGE & CRITICAL CARE
          </span>
          <h1>Emergency Medical Response</h1>
          <p>
            Connect instantly with verified on-duty emergency physicians via direct live video consultation.
            No advance appointment needed. Calls connected under 60 seconds or dropped by connection issues are free.
          </p>

          <div className="emergency-cta-group">
            <button
              type="button"
              className="button emergency-launch-btn"
              onClick={() => handleStartEmergencyCall()}
              disabled={startingCall || (!patientStatus.hasDue && activeDoctors.length === 0)}
            >
              <Video size={20} />
              {startingCall
                ? 'Connecting to Doctor...'
                : patientStatus.hasDue
                ? `Clear Due to Connect (₹${patientStatus.dueAmount})`
                : 'Connect to Emergency Doctor Now'}
            </button>

            <button
              type="button"
              className="button emergency-refresh-btn"
              onClick={() => setShowDiagnostics((v) => !v)}
              title="Check REST, socket, camera and TURN status"
            >
              <Zap size={16} /> {showDiagnostics ? 'Hide Diagnostics' : 'Call Diagnostics'}
            </button>

            <button
              type="button"
              className="button emergency-refresh-btn"
              onClick={loadData}
              title="Refresh doctor availability"
            >
              <RefreshCw size={16} /> Check Live Duty Status
            </button>
          </div>
        </div>

        <div className="emergency-hero-card">
          <div className="hero-status-header">
            <span>On-Duty System Status</span>
            <span className={activeDoctors.length > 0 ? 'status-dot-active' : 'status-dot-busy'}>
              {activeDoctors.length > 0 ? '🟢 LIVE' : '🟡 ON STANDBY'}
            </span>
          </div>
          <div className="hero-stat-large">
            <strong>{activeDoctors.length}</strong>
            <span>Emergency Doctors Available Now</span>
          </div>
          <div className="hero-hotlines">
            <div className="hotline-chip">
              <Ambulance size={14} color="#ef4444" />
              <span>Ambulance: <strong>108</strong></span>
            </div>
            <div className="hotline-chip">
              <PhoneCall size={14} color="#3b82f6" />
              <span>National Health: <strong>102</strong></span>
            </div>
          </div>
        </div>
      </div>

      {showDiagnostics && <CallDiagnosticsPanel rtc={null} />}

      {/* Unpaid Due Warning Banner */}
      {patientStatus.hasDue && (
        <div className="emergency-due-banner">
          <div className="due-banner-icon">
            <AlertCircle size={28} />
          </div>
          <div className="due-banner-content">
            <h4>Outstanding Emergency Consultation Fee: ₹{patientStatus.dueAmount}</h4>
            <p>
              You have a pending emergency consultation fee from your session on{' '}
              <strong>{patientStatus.dueCall?.date || 'a recent emergency call'}</strong>.
              Outstanding dues must be settled to unlock a new emergency video call, or you can clear it when you
              book your next appointment. Your treating doctor can also waive it within 24 hours.
            </p>
          </div>
          <button
            type="button"
            className="button button-danger-light"
            onClick={() => setShowPayDueModal(true)}
          >
            <CreditCard size={16} /> Pay Due Now (₹{patientStatus.dueAmount})
          </button>
        </div>
      )}

      {/* Priority queue status */}
      {queueSession && (
        <div className="emergency-queue-panel">
          <div className="queue-position-row">
            <ListOrdered size={22} color="#b45309" />
            <div>
              <span className="queue-position-number">#{queueSession.position ?? '—'}</span>
              <small>
                All on-duty emergency doctors are assisting other patients. You are next in the priority queue
                {queueSession.urgency ? ` (triage: ${queueSession.urgency})` : ''} and will be connected automatically.
              </small>
            </div>
          </div>
          <div className="queue-actions-row">
            <button
              type="button"
              className="button button-soft button-sm"
              onClick={async () => {
                const leavingCallId = queueSession.callId;
                leftQueueCallIdsRef.current.add(String(leavingCallId));
                setQueueSession(null);
                try {
                  await api.post(`/emergency/${leavingCallId}/end-call`, {});
                } catch {
                  /* already closed */
                }
                loadData();
              }}
            >
              Leave the queue
            </button>
            <span className="urgency-chip urgency-moderate">
              <Clock size={12} /> Auto-connecting · dial 108 if this is life-threatening
            </span>
          </div>
        </div>
      )}

      {error && <div className="auth-error" style={{ margin: '14px 0' }}>{error}</div>}

      {/* Active On-Duty Emergency Doctors */}
      <section className="surface emergency-section">
        <div className="section-heading">
          <div>
            <h2>Doctors Active on Emergency Duty</h2>
            <p>Physicians logged in and actively accepting live emergency video calls right now</p>
          </div>
          <span className="live-count-chip">{activeDoctors.length} Available</span>
        </div>

        {loading ? (
          <div className="empty-state">Checking live emergency availability...</div>
        ) : activeDoctors.length > 0 ? (
          <div className="emergency-doctors-grid">
            {activeDoctors.map((doc) => (
              <div className="emergency-doctor-card surface" key={doc._id}>
                <div className="emg-doc-top">
                  <div className="emg-avatar-wrap">
                    <img
                      src={doc.profilePhoto || 'https://images.unsplash.com/photo-1622253692010-333f2da6031d?w=120&h=120&fit=crop'}
                      alt={doc.name}
                      className="emg-avatar-img"
                    />
                    <span className="emg-duty-badge" title="Active on Emergency Duty">⚡</span>
                  </div>
                  <div className="emg-doc-details">
                    <span className="emg-verified"><ShieldCheck size={13} /> Verified On-Duty</span>
                    <h3>{doc.name}</h3>
                    <p className="emg-specialty">{doc.specialization} · {doc.experience} yrs exp</p>
                    <p className="emg-hospital">{doc.hospital}</p>
                  </div>
                </div>

                <div className="emg-card-footer">
                  <div className="emg-fee">
                    <small>Emergency Fee (Pay After Call)</small>
                    <strong>₹{doc.emergencyFee}</strong>
                  </div>
                  <button
                    type="button"
                    className="button button-primary button-sm"
                    onClick={() => handleStartEmergencyCall(doc._id)}
                    disabled={startingCall}
                  >
                    <Video size={14} /> Call Now
                  </button>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="emergency-empty-box">
            <Ambulance size={36} color="#64748b" />
            <h3>No Doctor Free on Emergency Duty Right Now</h3>
            <p>
              On-duty physicians are currently assisting other patients. You can still start a call — you will be placed
              in the priority queue and connected automatically when a doctor frees up.
              If this is life-threatening, dial <strong>108</strong> (Ambulance) or <strong>112</strong> immediately.
            </p>
            <button type="button" className="button button-soft" onClick={loadData}>
              <RefreshCw size={15} /> Check Again
            </button>
          </div>
        )}
      </section>

      {/* Emergency Call History & Billing Status */}
      <section className="surface emergency-section" style={{ marginTop: '24px' }}>
        <div className="section-heading">
          <div>
            <h2>Your Emergency Consultation History</h2>
            <p>Past emergency video sessions, prescriptions and payment clearance status</p>
          </div>
        </div>

        {history.length > 0 ? (
          <div className="patient-table emergency-history-table">
            <div className="table-header">
              <span>Doctor</span>
              <span>Date & Time</span>
              <span>Connected</span>
              <span>Fee</span>
              <span>Payment Status</span>
              <span>Action</span>
            </div>
            {history.map((call) => {
              const connected = call.connectedDurationSeconds || call.durationSeconds;
              return (
                <div className="table-row" key={call._id}>
                  <div>
                    <b>{call.doctorId?.userId?.name ? `Dr. ${call.doctorId.userId.name}` : 'Emergency Doctor'}</b>
                    <small style={{ display: 'block', color: '#64748b' }}>{call.doctorId?.specialization || 'Emergency Specialist'}</small>
                  </div>
                  <div>
                    <span>{new Date(call.createdAt).toLocaleDateString('en-IN')}</span>
                    <small style={{ display: 'block', color: '#94a3b8' }}>
                      {new Date(call.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </small>
                  </div>
                  <span>{connected ? `${Math.floor(connected / 60)}m ${connected % 60}s` : '—'}</span>
                  <span><strong>₹{call.emergencyFee || 499}</strong></span>
                  <div>
                    {call.paymentStatus === 'paid' ? (
                      <span className="emg-paid-badge"><CheckCircle size={13} /> Paid</span>
                    ) : call.paymentStatus === 'waived' ? (
                      <span className="emg-paid-badge"><CheckCircle size={13} /> Fee Waived</span>
                    ) : (
                      <span className="emg-unpaid-badge"><AlertCircle size={13} /> Unpaid Due</span>
                    )}
                    {call.waiverReason && (
                      <small style={{ display: 'block', color: '#64748b', marginTop: '2px' }}>{call.waiverReason}</small>
                    )}
                    {call.prescription?.issuedAt && (
                      <small style={{ display: 'block', color: '#0f766e', marginTop: '2px' }}>
                        Prescription issued
                      </small>
                    )}
                  </div>
                  <div style={{ display: 'grid', gap: '6px' }}>
                    {call.paymentStatus === 'unpaid' ? (
                      <button
                        type="button"
                        className="button button-primary button-sm"
                        onClick={() => setShowPayDueModal(true)}
                      >
                        Clear Due
                      </button>
                    ) : (
                      <span style={{ fontSize: '12px', color: '#10b981' }}>Receipt Cleared</span>
                    )}
                    {call.status === 'completed' && !call.reviewedByPatient && (
                      <button
                        type="button"
                        className="button button-soft button-sm"
                        onClick={() => openReviewFor(call)}
                      >
                        <Star size={13} /> Rate
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="empty-state">No past emergency consultations recorded.</div>
        )}
      </section>

      {/* Active Live Video Call Modal */}
      {activeCallSession && (
        <EmergencyVideoCallModal
          key={activeCallSession.callId}
          doctor={activeCallSession.doctor}
          callId={activeCallSession.callId}
          initialFee={activeCallSession.emergencyFee}
          onClose={() => setActiveCallSession(null)}
          onCallCompleted={() => loadData()}
        />
      )}

      {/* Pay Due Modal */}
      {showPayDueModal && (
        <EmergencyPayDueModal
          dueInfo={patientStatus}
          onClose={() => setShowPayDueModal(false)}
          onSuccess={() => loadData()}
        />
      )}

      {/* Review Modal */}
      {reviewTarget && (
        <ReviewModal
          target={reviewTarget}
          onClose={() => setReviewTarget(null)}
          onSuccess={() => loadData()}
        />
      )}
    </div>
  );
}
