import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Mic, MicOff, Video, VideoOff, PhoneOff, ShieldCheck,
  Clock, AlertTriangle, CheckCircle, CreditCard, Smartphone, Building2, X, PhoneCall, ClipboardList
} from 'lucide-react';
import EmergencyPrescriptionPanel from './EmergencyPrescriptionPanel';
import CallDiagnosticsPanel from './CallDiagnosticsPanel';
import api from '../utils/api';
import { getSocket } from '../utils/socket';
import useEmergencyRTC from '../hooks/useEmergencyRTC';
import './EmergencyStyles.css';

export default function EmergencyVideoCallModal({ doctor, callId, initialFee = 499, onClose, onCallCompleted }) {
  const [micActive, setMicActive] = useState(true);
  const [videoActive, setVideoActive] = useState(true);
  const [callState, setCallState] = useState('waiting'); // 'waiting' | 'connected' | 'ended'
  const [callDuration, setCallDuration] = useState(0);
  const [summaryData, setSummaryData] = useState(null);
  const [showPayment, setShowPayment] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [paying, setPaying] = useState(false);
  const [payMethod, setPayMethod] = useState('upi');
  const [paymentSuccess, setPaymentSuccess] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);

  const localVideoRef = useRef(null);
  const remoteVideoRef = useRef(null);
  const remoteAudioRef = useRef(null);
  const endedRef = useRef(false);

  const peerUserId = String(doctor?.userId?._id || doctor?.userId || '') || null;

  // Lock background page scroll while the video modal is open
  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const rtc = useEmergencyRTC({
    callId,
    peerUserId,
    role: 'caller',
    active: callState === 'connected',
  });

  // Patient waits for the doctor to accept → then negotiate the WebRTC offer
  useEffect(() => {
    const socket = getSocket();
    if (!socket) return undefined;

    const onAccepted = (msg) => {
      if (String(msg?.callId) !== String(callId)) return;
      setCallState('connected');
    };

    const onEnded = (msg) => {
      if (String(msg?.callId) !== String(callId) || endedRef.current) return;
      handlePeerEnded(msg?.reason);
    };

    socket.on('call:accepted', onAccepted);
    socket.on('call:ended', onEnded);
    return () => {
      socket.off('call:accepted', onAccepted);
      socket.off('call:ended', onEnded);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callId]);

  // Fallback polling while waiting, in case call:accepted / call:ended socket event was missed
  useEffect(() => {
    if (callState !== 'waiting' || !callId) return undefined;
    let cancelled = false;

    const pollStatus = async () => {
      try {
        const { data } = await api.get(`/emergency/${callId}/status`);
        if (cancelled || endedRef.current) return;
        if (data?.status === 'connected') {
          setCallState('connected');
        } else if (data?.status === 'cancelled' || data?.status === 'completed') {
          handlePeerEnded('declined');
        }
      } catch {
        /* ignore transient poll error */
      }
    };

    const timer = setInterval(pollStatus, 3000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callState, callId]);

  // Once connected, the patient (caller) starts the WebRTC handshake
  useEffect(() => {
    if (callState === 'connected') {
      rtc.beginAsCaller();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callState]);

  // Bind video elements to the local/remote streams
  useEffect(() => {
    if (localVideoRef.current && rtc.localStream) {
      localVideoRef.current.srcObject = rtc.localStream;
      localVideoRef.current.play?.().catch(() => {});
    }
  }, [rtc.localStream, videoActive, callState]);

  useEffect(() => {
    const el = remoteVideoRef.current;
    if (!el || !rtc.remoteStream || rtc.remoteTrackStats.video === 0) return;
    if (el.srcObject !== rtc.remoteStream) {
      el.srcObject = rtc.remoteStream;
    }
    el.muted = true; // video plays muted; dedicated <audio> handles remote voice without autoplay blocks
    el.play?.().catch(() => {});
  }, [rtc.remoteStream, rtc.remoteTrackStats.video, callState]);

  const tryPlayRemoteAudio = () => {
    const audioEl = remoteAudioRef.current;
    if (!audioEl || !rtc.remoteStream) return;
    if (audioEl.srcObject !== rtc.remoteStream) {
      audioEl.srcObject = rtc.remoteStream;
    }
    audioEl.muted = false;
    audioEl.volume = 1;
    audioEl.play?.()
      .then(() => setAudioBlocked(false))
      .catch((err) => {
        if (err?.name === 'NotAllowedError') {
          setAudioBlocked(true);
        }
      });
  };

  useEffect(() => {
    if (rtc.remoteStream && rtc.remoteTrackStats.audio > 0) {
      tryPlayRemoteAudio();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rtc.remoteStream, rtc.remoteTrackStats.audio, callState]);

  // Billing timer starts only once the call is connected
  useEffect(() => {
    if (callState !== 'connected') return undefined;
    const timer = setInterval(() => {
      setCallDuration((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [callState]);

  const finalizeEnd = async () => {
    if (endedRef.current) return;
    endedRef.current = true;
    rtc.teardown();
    setCallState('ended');

    try {
      const { data } = await api.post(`/emergency/${callId}/end-call`, {
        connectionQuality: rtc.quality,
      });
      setSummaryData(data);
    } catch (err) {
      console.error('Error ending call in backend:', err.message);
      setSummaryData({
        callId,
        durationSeconds: callDuration,
        connectedDurationSeconds: callDuration,
        durationFormatted: `${Math.floor(callDuration / 60)}m ${callDuration % 60}s`,
        emergencyFee: initialFee,
        paymentStatus: 'unpaid',
      });
    }
  };

  // Doctor ended / declined the call on their side (they handle the billing record)
  const handlePeerEnded = (reason) => {
    if (endedRef.current) return;
    endedRef.current = true; // prevent posting end-call; the doctor already did
    rtc.teardown();
    setCallState('ended');
    setSummaryData({
      callId,
      durationFormatted: '—',
      emergencyFee: initialFee,
      paymentStatus: reason === 'declined' ? 'waived' : 'unpaid',
      waiverReason:
        reason === 'declined'
          ? 'The doctor could not take this call, so no consultation fee was charged.'
          : undefined,
      doctorName: doctor?.name || 'Emergency Doctor',
      doctorEnded: true,
    });
  };

  const handleEndCall = () => {
    if (endedRef.current) return;

    const socket = getSocket();
    if (socket && peerUserId) {
      socket.emit('call:ended', { callId, toUserId: peerUserId, reason: 'patient_left' });
    }
    finalizeEnd();
  };

  const handlePayNow = async () => {
    setPaying(true);
    try {
      await api.post(`/emergency/${callId}/pay`, {
        paymentMethod: payMethod,
      });
      setPaymentSuccess(true);
      setTimeout(() => {
        if (onCallCompleted) onCallCompleted();
        onClose();
      }, 2500);
    } catch (err) {
      alert(err.response?.data?.message || 'Payment error, please try again.');
    } finally {
      setPaying(false);
    }
  };

  const handleDone = () => {
    if (onCallCompleted) onCallCompleted();
    onClose();
  };

  const toggleMic = () => {
    const next = !micActive;
    rtc.setMicEnabled(next);
    setMicActive(next);
  };

  const toggleVideo = () => {
    const next = !videoActive;
    rtc.setVideoEnabled(next);
    setVideoActive(next);
  };

  const formatTimer = (secs) => {
    const m = String(Math.floor(secs / 60)).padStart(2, '0');
    const s = String(secs % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  const isFreeCall = summaryData?.paymentStatus === 'waived';
  const summaryFee = summaryData?.emergencyFee || initialFee;

  return createPortal(
    <div className="emergency-modal-backdrop">
      <div className="emergency-call-window surface">
        {callState === 'waiting' ? (
          /* Waiting-for-accept screen */
          <div className="call-summary-screen">
            <div className="incoming-radar-wrap">
              <div className="incoming-radar-circle circle-1" />
              <div className="incoming-radar-circle circle-2" />
              <div className="incoming-radar-circle circle-3" />
              <div className="incoming-center-icon">
                <PhoneCall size={34} color="#ffffff" />
              </div>
            </div>
            <h2>Connecting to {doctor?.name || 'Emergency Doctor'}</h2>
            <p className="summary-sub">
              {doctor?.onlineNow === false
                ? 'The doctor is not online right now. Waiting up to 2 minutes for them to accept — you can cancel and try another on-duty doctor.'
                : 'Calling the doctor now. The consultation starts as soon as they accept.'}
            </p>
            <div className="summary-buttons-row">
              <button type="button" className="button button-danger-light" onClick={handleEndCall}>
                <PhoneOff size={16} /> Cancel Call Request
              </button>
            </div>
          </div>
        ) : callState === 'connected' ? (
          <div className="call-active-container">
            {/* Call Header Bar */}
            <div className="call-header-bar">
              <div className="call-doctor-info">
                <div className="pulse-indicator" />
                <div>
                  <h3 className="call-doc-name">{doctor?.name || 'Dr. Emergency Specialist'}</h3>
                  <span className="call-doc-meta">
                    {doctor?.specialization || 'Critical Care'} · {doctor?.hospital || 'CareFlow Trauma Center'}
                  </span>
                </div>
              </div>
              <div className="call-badges">
                <span className="live-pill">
                  <span className="red-dot" />
                  {rtc.peerStatus === 'connected'
                    ? 'LIVE EMERGENCY'
                    : rtc.peerStatus === 'reconnecting'
                    ? 'RECONNECTING...'
                    : 'CONNECTING...'}
                </span>
                <span className="timer-pill">
                  <Clock size={13} /> {formatTimer(callDuration)}
                </span>
              </div>
            </div>

            {/* Video Stream Stage */}
            <div className="video-stream-stage" onClick={() => audioBlocked && tryPlayRemoteAudio()}>
              <audio ref={remoteAudioRef} autoPlay playsInline style={{ display: 'none' }} />
              {/* Doctor Main Video Feed (real remote WebRTC stream) */}
              <div className="doctor-video-feed">
                {rtc.remoteStream && rtc.remoteTrackStats.video > 0 ? (
                  <>
                    <video
                      ref={remoteVideoRef}
                      autoPlay
                      playsInline
                      muted
                      className="remote-video-element"
                      style={{ width: '100%', height: '100%', objectFit: 'cover', background: '#090d16' }}
                    />
                  </>
                ) : (
                  <div className="remote-doctor-visual">
                    <img
                      src={doctor?.profilePhoto || 'https://images.unsplash.com/photo-1622253692010-333f2da6031d?w=400&h=400&fit=crop'}
                      alt="Doctor"
                      className="doctor-feed-img"
                    />
                    <div className="doctor-overlay-name">
                      <ShieldCheck size={14} color="#10b981" />
                      <span>
                        {rtc.peerStatus === 'reconnecting' || rtc.peerStatus === 'failed'
                          ? 'Connection unstable — reconnecting...'
                          : rtc.peerStatus === 'connected' && rtc.remoteTrackStats.audio > 0
                          ? `Audio connected · ${doctor?.name || 'doctor'}'s camera is off`
                          : `Waiting for ${doctor?.name || 'doctor'}'s video...`}
                      </span>
                    </div>
                  </div>
                )}
                {audioBlocked && (
                  <button
                    type="button"
                    className="button button-primary button-sm"
                    style={{ position: 'absolute', bottom: '14px', left: '14px', zIndex: 5 }}
                    onClick={(e) => {
                      e.stopPropagation();
                      tryPlayRemoteAudio();
                    }}
                  >
                    Tap to Unmute Doctor Audio
                  </button>
                )}
                {rtc.peerStatus === 'connected' && rtc.remoteTrackStats.audio === 0 && (
                  <div
                    className="doctor-overlay-name"
                    style={{ top: '14px', bottom: 'auto', background: 'rgba(220,38,38,0.85)' }}
                  >
                    <span>Doctor microphone not sending audio</span>
                  </div>
                )}
              </div>

              {/* Patient Local Video (Picture-in-Picture) */}
              <div className="patient-pip-feed">
                {videoActive ? (
                  <video
                    ref={localVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="pip-video-element"
                  />
                ) : (
                  <div className="pip-video-off">
                    <VideoOff size={18} color="#94a3b8" />
                    <span>Camera off</span>
                  </div>
                )}
                <span className="pip-label">You (Patient)</span>
              </div>
            </div>

            {/* In-Call Alert Strip */}
            <div className="emergency-call-strip">
              <AlertTriangle size={15} color="#eab308" />
              <span>
                {rtc.peerStatus === 'connected'
                  ? 'Live two-way video consultation active. Calls connected under 60 seconds, or dropped by connection interference, are free of charge.'
                  : 'Establishing encrypted peer-to-peer video link with the doctor...'}
              </span>
            </div>

            {rtc.mediaError && (
              <div className="auth-error" style={{ margin: '8px 14px' }}>{rtc.mediaError}</div>
            )}

            {rtc.peerStatus === 'failed' && (
              <div className="auth-error" style={{ margin: '8px 14px' }}>
                Video/audio connection failed across networks. Open Diagnostics below — if TURN relay is missing, configure METERED_API_KEY + METERED_APP_NAME (or TURN_HOST) on Render.
              </div>
            )}

            {/* In-call extras: live diagnostics + prescription (doctor) */}
            <CallDiagnosticsPanel rtc={rtc} show={showDiagnostics} />

            {/* Call Control Action Bar */}
            <div className="call-actions-bar">
              <button
                type="button"
                className={`call-action-btn ${!micActive ? 'btn-muted' : ''}`}
                onClick={toggleMic}
                title={micActive ? 'Mute Microphone' : 'Unmute Microphone'}
              >
                {micActive ? <Mic size={20} /> : <MicOff size={20} />}
                <span>{micActive ? 'Mute' : 'Unmuted'}</span>
              </button>

              <button
                type="button"
                className={`call-action-btn ${!videoActive ? 'btn-muted' : ''}`}
                onClick={toggleVideo}
                title={videoActive ? 'Turn Video Off' : 'Turn Video On'}
              >
                {videoActive ? <Video size={20} /> : <VideoOff size={20} />}
                <span>{videoActive ? 'Stop Video' : 'Start Video'}</span>
              </button>

              <button
                type="button"
                className={`call-action-btn ${showDiagnostics ? 'btn-muted' : ''}`}
                onClick={() => setShowDiagnostics((v) => !v)}
                title="Connection diagnostics"
              >
                <ClipboardList size={20} />
                <span>Diagnostics</span>
              </button>

              <button
                type="button"
                className="call-action-btn end-call-btn"
                onClick={handleEndCall}
                title="End Consultation"
              >
                <PhoneOff size={22} />
                <span>End Call</span>
              </button>
            </div>
          </div>
        ) : !showPayment ? (
          /* Post-Call Summary Screen */
          <div className="call-summary-screen">
            <div className="summary-icon-circle">
              <CheckCircle size={36} color={isFreeCall ? '#10b981' : '#0f766e'} />
            </div>
            <h2>{isFreeCall ? 'No Fee Charged For This Call' : 'Emergency Consultation Concluded'}</h2>
            <p className="summary-sub">
              Your direct emergency session with <strong>{summaryData?.doctorName || doctor?.name}</strong> has ended.
            </p>

            {isFreeCall && (
              <div className="due-notice-box" style={{ borderColor: '#10b981' }}>
                <CheckCircle size={18} color="#10b981" />
                <div>
                  <b>Fee Exempt:</b>
                  <p>{summaryData?.waiverReason || 'This call was fee-exempt.'}</p>
                </div>
              </div>
            )}

            <div className="summary-metrics-card">
              <div className="metric-row">
                <span>Connected Duration</span>
                <strong>{summaryData?.durationFormatted || `${Math.floor(callDuration / 60)}m ${callDuration % 60}s`}</strong>
              </div>
              <div className="metric-row">
                <span>Doctor</span>
                <span>{doctor?.name}</span>
              </div>
              <div className="metric-row">
                <span>Specialization</span>
                <span>{doctor?.specialization || 'Emergency Specialist'}</span>
              </div>
              <div className="metric-divider" />
              <div className="metric-row total-fee-row">
                <span>{isFreeCall ? 'Emergency Consultation Fee' : 'Emergency Consultation Fee Due'}</span>
                <span className="fee-amount">{isFreeCall ? '₹0 (Waived)' : `₹${summaryFee}`}</span>
              </div>
            </div>

            {!isFreeCall && (
              <div className="due-notice-box">
                <AlertTriangle size={18} color="#d97706" />
                <div>
                  <b>Payment Policy for Emergency Consultations:</b>
                  <p>
                    You can pay now, or choose Pay Later. If unpaid, this amount remains an outstanding due on your account
                    and is added to your next appointment booking. Your doctor can also waive this fee within 24 hours.
                    A new emergency call cannot be initiated until this fee is cleared or waived.
                  </p>
                </div>
              </div>
            )}

            <div className="summary-buttons-row">
              {isFreeCall ? (
                <button type="button" className="button button-primary" onClick={handleDone}>
                  Done
                </button>
              ) : (
                <>
                  <button type="button" className="button button-soft" onClick={handleDone}>
                    Pay Later (Add to Account Due)
                  </button>
                  <button type="button" className="button button-primary" onClick={() => setShowPayment(true)}>
                    Pay ₹{summaryFee} Now
                  </button>
                </>
              )}
            </div>
          </div>
        ) : (
          /* Payment Form Screen */
          <div className="call-payment-screen">
            <button className="modal-close icon-button" onClick={() => setShowPayment(false)}>
              <X size={18} />
            </button>
            {paymentSuccess ? (
              <div className="pay-success-state">
                <CheckCircle size={44} color="#10b981" />
                <h3>Emergency Fee Cleared!</h3>
                <p>Your receipt has been emailed and your emergency line is fully active.</p>
              </div>
            ) : (
              <>
                <h3>Settle Emergency Consultation Fee</h3>
                <p className="pay-subtitle">
                  Total Due: <strong style={{ color: '#0f766e', fontSize: '18px' }}>₹{summaryFee}</strong>
                </p>

                <div className="pay-method-selector">
                  <button
                    type="button"
                    className={`pay-method-chip ${payMethod === 'upi' ? 'active' : ''}`}
                    onClick={() => setPayMethod('upi')}
                  >
                    <Smartphone size={16} /> UPI (GPay / PhonePe / Paytm)
                  </button>
                  <button
                    type="button"
                    className={`pay-method-chip ${payMethod === 'card' ? 'active' : ''}`}
                    onClick={() => setPayMethod('card')}
                  >
                    <CreditCard size={16} /> Credit / Debit Card
                  </button>
                  <button
                    type="button"
                    className={`pay-method-chip ${payMethod === 'netbanking' ? 'active' : ''}`}
                    onClick={() => setPayMethod('netbanking')}
                  >
                    <Building2 size={16} /> Net Banking
                  </button>
                </div>

                <div className="pay-action-buttons">
                  <button
                    type="button"
                    className="button button-primary button-wide"
                    disabled={paying}
                    onClick={handlePayNow}
                  >
                    {paying ? 'Processing Payment...' : `Confirm & Pay ₹${summaryFee}`}
                  </button>
                  <button
                    type="button"
                    className="button button-soft button-wide"
                    onClick={handleDone}
                    style={{ marginTop: '8px' }}
                  >
                    Pay Later Instead
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}
