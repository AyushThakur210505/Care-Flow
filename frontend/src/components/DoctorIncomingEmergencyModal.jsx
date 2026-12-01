import { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  PhoneCall, PhoneOff, Video, VideoOff, Mic, MicOff,
  ShieldCheck, AlertTriangle, Clock, User, X, ClipboardList
} from 'lucide-react';
import EmergencyPrescriptionPanel from './EmergencyPrescriptionPanel';
import CallDiagnosticsPanel from './CallDiagnosticsPanel';
import api from '../utils/api';
import { getSocket } from '../utils/socket';
import useEmergencyRTC from '../hooks/useEmergencyRTC';
import './EmergencyStyles.css';

export default function DoctorIncomingEmergencyModal({ incomingCall, onDismiss, onCallEnded }) {
  const [callState, setCallState] = useState('ringing'); // 'ringing' | 'connected'
  const [micActive, setMicActive] = useState(true);
  const [videoActive, setVideoActive] = useState(true);
  const [callDuration, setCallDuration] = useState(0);
  const [acceptError, setAcceptError] = useState('');
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [audioBlocked, setAudioBlocked] = useState(false);

  const doctorVideoRef = useRef(null);
  const patientVideoRef = useRef(null);
  const patientAudioRef = useRef(null);
  const audioContextRef = useRef(null);
  const ringIntervalRef = useRef(null);
  const endedRef = useRef(false);

  const callId = incomingCall?._id;
  const patient = incomingCall?.patient || {};
  const peerUserId = String(patient?._id || patient || '') || null;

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
    role: 'callee',
    active: callState === 'connected',
  });

  // Play a ringing sound synthesizer while in 'ringing' state
  useEffect(() => {
    if (callState !== 'ringing') return undefined;

    const stopRinging = () => {
      if (ringIntervalRef.current) {
        clearInterval(ringIntervalRef.current);
        ringIntervalRef.current = null;
      }
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
        audioContextRef.current = null;
      }
    };

    const playChime = () => {
      try {
        const AudioContext = window.AudioContext || window.webkitAudioContext;
        if (!AudioContext) return;
        if (!audioContextRef.current || audioContextRef.current.state === 'closed') {
          audioContextRef.current = new AudioContext();
        }
        const ctx = audioContextRef.current;

        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, ctx.currentTime); // A5 note
        osc.frequency.setValueAtTime(660, ctx.currentTime + 0.15); // E5 note
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.4);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.4);
      } catch (e) {
        // AudioContext requires user interaction on some browsers
      }
    };

    playChime();
    ringIntervalRef.current = setInterval(playChime, 2000);

    return stopRinging;
  }, [callState]);

  // Patient cancelled the request, or ended the call from their side
  useEffect(() => {
    const socket = getSocket();
    if (!socket || !callId) return undefined;

    const onEnded = (msg) => {
      if (String(msg?.callId) !== String(callId) || endedRef.current) return;
      // Patient left — end quietly on our side without re-posting end-call
      endedRef.current = true;
      if (ringIntervalRef.current) {
        clearInterval(ringIntervalRef.current);
        ringIntervalRef.current = null;
      }
      if (audioContextRef.current) {
        audioContextRef.current.close().catch(() => {});
        audioContextRef.current = null;
      }
      rtc.teardown();
      onDismiss();
    };

    socket.on('call:ended', onEnded);
    return () => socket.off('call:ended', onEnded);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [callId]);

  // Billing timer while connected
  useEffect(() => {
    if (callState !== 'connected') return undefined;
    const timer = setInterval(() => {
      setCallDuration((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [callState]);

  // Bind video elements to local/remote streams
  useEffect(() => {
    if (doctorVideoRef.current && rtc.localStream) {
      doctorVideoRef.current.srcObject = rtc.localStream;
      doctorVideoRef.current.play?.().catch(() => {});
    }
  }, [rtc.localStream, videoActive, callState]);

  useEffect(() => {
    const el = patientVideoRef.current;
    if (!el || !rtc.remoteStream || rtc.remoteTrackStats.video === 0) return;
    if (el.srcObject !== rtc.remoteStream) {
      el.srcObject = rtc.remoteStream;
    }
    el.muted = true; // video plays muted; dedicated <audio> plays patient voice reliably
    el.play?.().catch(() => {});
  }, [rtc.remoteStream, rtc.remoteTrackStats.video, callState]);

  const tryPlayPatientAudio = () => {
    const audioEl = patientAudioRef.current;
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
      tryPlayPatientAudio();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rtc.remoteStream, rtc.remoteTrackStats.audio, callState]);

  const handleAnswerCall = async () => {
    if (ringIntervalRef.current) clearInterval(ringIntervalRef.current);
    setAcceptError('');

    try {
      await api.post(`/emergency/${callId}/accept`);
    } catch (err) {
      const status = err.response?.status;
      if (status === 410) {
        onDismiss();
        return;
      }
      setAcceptError(err.response?.data?.message || 'Could not accept this call.');
      return;
    }

    setCallState('connected');
    await rtc.beginAsCallee();

    // Tell the waiting patient we joined and our RTCPeerConnection is ready
    const socket = getSocket();
    if (socket && peerUserId) {
      socket.emit('call:accepted', { callId, toUserId: peerUserId });
    }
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

  const stopAudioAlert = () => {
    if (ringIntervalRef.current) {
      clearInterval(ringIntervalRef.current);
      ringIntervalRef.current = null;
    }
    if (audioContextRef.current) {
      audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
  };

  const handleEndCall = async () => {
    if (endedRef.current) return;
    endedRef.current = true;
    stopAudioAlert();

    const socket = getSocket();
    if (socket && peerUserId) {
      socket.emit('call:ended', { callId, toUserId: peerUserId, reason: 'doctor_left' });
    }
    rtc.teardown();

    try {
      if (callId) {
        await api.post(`/emergency/${callId}/end-call`, {
          connectionQuality: rtc.quality,
        });
      }
    } catch (e) {
      console.error('Error ending emergency call:', e.message);
    }

    if (onCallEnded) onCallEnded();
    else onDismiss();
  };

  const handleDecline = async () => {
    if (endedRef.current) return;
    endedRef.current = true;
    stopAudioAlert();

    const socket = getSocket();
    if (socket && peerUserId) {
      socket.emit('call:ended', { callId, toUserId: peerUserId, reason: 'declined' });
    }
    try {
      await api.post(`/emergency/${callId}/cancel`);
    } catch (e) {
      console.error('Error cancelling emergency call:', e.message);
    }
    onDismiss();
  };

  const formatTimer = (secs) => {
    const m = String(Math.floor(secs / 60)).padStart(2, '0');
    const s = String(secs % 60).padStart(2, '0');
    return `${m}:${s}`;
  };

  return createPortal(
    <div className="emergency-modal-backdrop" style={{ zIndex: 1200 }}>
      {callState === 'ringing' ? (
        /* Ringing Incoming Call Dialog */
        <div className="incoming-call-dialog surface">
          <div className="incoming-radar-wrap">
            <div className="incoming-radar-circle circle-1" />
            <div className="incoming-radar-circle circle-2" />
            <div className="incoming-radar-circle circle-3" />
            <div className="incoming-center-icon">
              <PhoneCall size={34} color="#ffffff" />
            </div>
          </div>

          <span className="incoming-alert-badge">
            <span className="red-dot" /> LIVE EMERGENCY CALL
          </span>

          <h2>Patient Requesting Emergency Video Call</h2>
          <p className="incoming-patient-name">
            <strong>{patient.name || 'Patient in Emergency'}</strong>
          </p>

          {acceptError && (
            <div className="auth-error" style={{ margin: '10px 0' }}>{acceptError}</div>
          )}

          <div className="incoming-details-box">
            <div className="incoming-detail-row">
              <span>Reason / Symptoms</span>
              <strong>{incomingCall?.symptoms || 'Acute Emergency Medical Consultation'}</strong>
            </div>
            {patient.phone && (
              <div className="incoming-detail-row">
                <span>Contact Phone</span>
                <span>{patient.phone}</span>
              </div>
            )}
            <div className="incoming-detail-row">
              <span>Patient Email</span>
              <span>{patient.email}</span>
            </div>
            <div className="incoming-detail-row">
              <span>Consultation Mode</span>
              <span style={{ color: '#0f766e', fontWeight: 700 }}>Direct Video Call</span>
            </div>
            <div className="incoming-detail-row">
              <span>Fee Policy</span>
              <span>
                Calls under 60 seconds or with connection interference are free. You can waive the fee within 24 hours.
              </span>
            </div>
          </div>

          <div className="incoming-actions-row">
            <button
              type="button"
              className="button incoming-decline-btn"
              onClick={handleDecline}
            >
              <PhoneOff size={18} /> Decline / Dismiss
            </button>
            <button
              type="button"
              className="button incoming-answer-btn"
              onClick={handleAnswerCall}
            >
              <Video size={18} /> Answer & Join Video Consultation
            </button>
          </div>
        </div>
      ) : (
        /* Active Consultation Room for Doctor */
        <div className="emergency-call-window surface">
          <div className="call-active-container">
            {/* Call Header */}
            <div className="call-header-bar">
              <div className="call-doctor-info">
                <div className="pulse-indicator" />
                <div>
                  <h3 className="call-doc-name">
                    Patient: {patient.name || 'Patient'}
                  </h3>
                  <span className="call-doc-meta">
                    Emergency Consultation · {incomingCall?.symptoms || 'Acute Care'}
                  </span>
                </div>
              </div>
              <div className="call-badges">
                <span className="live-pill">
                  <span className="red-dot" />
                  {rtc.peerStatus === 'connected'
                    ? 'CLINICAL SESSION ACTIVE'
                    : rtc.peerStatus === 'reconnecting'
                    ? 'RECONNECTING...'
                    : 'CONNECTING...'}
                </span>
                <span className="timer-pill">
                  <Clock size={13} /> {formatTimer(callDuration)}
                </span>
              </div>
            </div>

            {/* Video Stage */}
            <div className="video-stream-stage" onClick={() => audioBlocked && tryPlayPatientAudio()}>
              <audio ref={patientAudioRef} autoPlay playsInline style={{ display: 'none' }} />
              {/* Main Feed: Patient (real remote WebRTC stream) */}
              <div className="doctor-video-feed">
                {rtc.remoteStream && rtc.remoteTrackStats.video > 0 ? (
                  <video
                    ref={patientVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="remote-video-element"
                    style={{ width: '100%', height: '100%', objectFit: 'cover', background: '#090d16' }}
                  />
                ) : (
                  <div className="remote-doctor-visual" style={{ background: '#090d16', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                    <div style={{ width: 90, height: 90, borderRadius: '50%', background: '#1e293b', border: '3px solid #334155', display: 'grid', placeItems: 'center', marginBottom: '14px' }}>
                      <User size={46} color="#94a3b8" />
                    </div>
                    <h4 style={{ color: '#ffffff', margin: 0, fontSize: '18px' }}>{patient.name}</h4>
                    <span style={{ color: '#94a3b8', fontSize: '12px', marginTop: '4px' }}>
                      {rtc.peerStatus === 'reconnecting' || rtc.peerStatus === 'failed'
                        ? 'Connection unstable — reconnecting...'
                        : rtc.peerStatus === 'connected' && rtc.remoteTrackStats.audio > 0
                        ? 'Audio connected · Patient camera is off or unavailable'
                        : 'Waiting for patient video...'}
                    </span>
                    <div className="doctor-overlay-name">
                      <ShieldCheck size={14} color="#10b981" />
                      <span>Patient: {patient.name}</span>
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
                      tryPlayPatientAudio();
                    }}
                  >
                    Tap to Unmute Patient Audio
                  </button>
                )}
                {rtc.peerStatus === 'connected' && rtc.remoteTrackStats.audio === 0 && (
                  <div
                    className="doctor-overlay-name"
                    style={{ top: '14px', bottom: 'auto', background: 'rgba(220,38,38,0.85)' }}
                  >
                    <span>Patient microphone not sending audio</span>
                  </div>
                )}
              </div>

              {/* Picture in Picture: Doctor's Webcam */}
              <div className="patient-pip-feed" style={{ width: '180px', height: '120px' }}>
                {videoActive ? (
                  <video
                    ref={doctorVideoRef}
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
                <span className="pip-label">You (Doctor)</span>
              </div>
            </div>

            {/* Banner */}
            <div className="emergency-call-strip">
              <AlertTriangle size={15} color="#eab308" />
              <span>
                Live two-way emergency consultation. Calls connected under 60 seconds or dropped by connection issues
                are automatically free. You can also waive this patient's fee within 24 hours from your emergency history.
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

            <CallDiagnosticsPanel rtc={rtc} show={showDiagnostics} />

            {/* Controls */}
            <div className="call-actions-bar">
              <button
                type="button"
                className={`call-action-btn ${!micActive ? 'btn-muted' : ''}`}
                onClick={toggleMic}
                title={micActive ? 'Mute Mic' : 'Unmute Mic'}
              >
                {micActive ? <Mic size={20} /> : <MicOff size={20} />}
                <span>{micActive ? 'Mute' : 'Unmuted'}</span>
              </button>

              <button
                type="button"
                className={`call-action-btn ${!videoActive ? 'btn-muted' : ''}`}
                onClick={toggleVideo}
                title={videoActive ? 'Turn Off Camera' : 'Turn On Camera'}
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
                <span>End Consultation</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}
