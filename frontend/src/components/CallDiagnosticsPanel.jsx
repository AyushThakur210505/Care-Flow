import { useState, useEffect } from 'react';
import { Activity, CheckCircle, AlertTriangle, Wifi, Camera, Server } from 'lucide-react';
import api from '../utils/api';
import { getSocket } from '../utils/socket';
import './CareAddons.css';

/**
 * Live WebRTC / socket diagnostics.
 *
 * Answers the viva question "how do you know the call is actually connected?"
 * and makes the three classic failure causes obvious:
 *   1. REST API unreachable
 *   2. Socket (signaling) not authenticated  -> ringing never arrives
 *   3. Camera/microphone permission denied   -> no media to send
 *   4. No TURN candidate gathered            -> media blocked across networks
 */
export default function CallDiagnosticsPanel({ rtc, show = true }) {
  const [serverInfo, setServerInfo] = useState(null);
  const [socketOk, setSocketOk] = useState(false);
  const [mediaOk, setMediaOk] = useState('checking'); // checking | ok | denied
  const [open, setOpen] = useState(true);

  useEffect(() => {
    let active = true;

    const refresh = () => {
      api
        .get('/emergency/diagnostics')
        .then(({ data }) => {
          if (active) setServerInfo(data);
        })
        .catch(() => {
          if (active) setServerInfo({ restApiLive: false });
        });

      const socket = getSocket();
      if (active) setSocketOk(Boolean(socket?.connected));
    };

    refresh();
    const timer = setInterval(refresh, 4000);

    navigator.mediaDevices
      ?.enumerateDevices?.()
      .then((devices) => {
        if (!active) return;
        const cams = devices.filter((d) => d.kind === 'videoinput').length;
        const mics = devices.filter((d) => d.kind === 'audioinput').length;
        setMediaOk(cams > 0 && mics > 0 ? 'ok' : 'denied');
      })
      .catch(() => setMediaOk('denied'));

    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);

  if (!show) return null;

  const peerOk = rtc?.peerStatus === 'connected';
  const turnAvailable = Boolean(rtc?.hasTurn);
  const relayCandidate = (rtc?.iceDetails || []).some((d) => d.type === 'TURN');
  const gatheringFailed = rtc?.iceState === 'failed';

  return (
    <div className="call-diagnostics">
      <h4>
        <Activity size={14} />
        Connection diagnostics
        <button
          type="button"
          className="button button-soft button-sm"
          style={{ marginLeft: 'auto', padding: '0.15rem 0.5rem', fontSize: '0.7rem' }}
          onClick={() => setOpen((v) => !v)}
        >
          {open ? 'Hide' : 'Details'}
        </button>
      </h4>

      <div className="diag-grid">
        <div className={`diag-item ${serverInfo?.restApiLive ? 'diag-ok' : 'diag-bad'}`}>
          <b>
            {serverInfo?.restApiLive ? <CheckCircle size={12} /> : <AlertTriangle size={12} />} REST API
          </b>
          <span>{serverInfo?.restApiLive ? 'Live' : 'Unreachable — start the backend'}</span>
        </div>

        <div className={`diag-item ${socketOk ? 'diag-ok' : 'diag-bad'}`}>
          <b>
            {socketOk ? <CheckCircle size={12} /> : <AlertTriangle size={12} />} Signaling socket
          </b>
          <span>{socketOk ? 'Connected & authenticated' : 'Not connected — ringing will not arrive'}</span>
        </div>

        <div className={`diag-item ${mediaOk === 'ok' ? 'diag-ok' : 'diag-warn'}`}>
          <b>
            {mediaOk === 'ok' ? <Camera size={12} /> : <AlertTriangle size={12} />} Camera / mic
          </b>
          <span>
            {mediaOk === 'ok' ? 'Devices available' : 'Permission denied or no devices — other side sees nothing'}
          </span>
        </div>

        <div className={`diag-item ${peerOk ? 'diag-ok' : gatheringFailed ? 'diag-bad' : 'diag-warn'}`}>
          <b>
            {peerOk ? <CheckCircle size={12} /> : <Wifi size={12} />} Peer connection
          </b>
          <span>{rtc?.peerStatus || 'idle'}</span>
        </div>

        <div className={`diag-item ${relayCandidate ? 'diag-ok' : turnAvailable ? 'diag-warn' : 'diag-bad'}`}>
          <b>
            {relayCandidate ? <CheckCircle size={12} /> : <Server size={12} />} TURN relay
          </b>
          <span>
            {relayCandidate
              ? 'Relay candidate gathered (works across networks)'
              : turnAvailable
              ? 'TURN configured, not yet used'
              : 'No TURN — calls may fail across different networks'}
          </span>
        </div>

        <div className={`diag-item ${rtc?.quality === 'good' || !rtc?.quality ? 'diag-ok' : 'diag-warn'}`}>
          <b>Call quality</b>
          <span>{rtc?.quality || 'n/a'}</span>
        </div>
      </div>

      {open && (
        <>
          {rtc && (
            <div className="diag-log">
              RTC: ICE source={rtc.iceSource} · signaling={rtc.signalingState} (sent {rtc.signalsSent}, recv{' '}
              {rtc.signalsReceived}) · iceConn={rtc.iceConnectionState} · local(a:
              {rtc.localStream?.getAudioTracks().length || 0},v:{rtc.localStream?.getVideoTracks().length || 0}) ·
              remote(a:{rtc.remoteStream?.getAudioTracks().length || 0},v:
              {rtc.remoteStream?.getVideoTracks().length || 0})
              {rtc.rtcError ? ` · error: ${rtc.rtcError}` : ''}
            </div>
          )}
          <div className="diag-log">
            ICE candidates gathered:{' '}
            {(rtc?.iceDetails || []).length === 0
              ? ' none yet'
              : rtc.iceDetails.map((d) => `${d.type}@${d.at}`).join(', ')}
          </div>
          {serverInfo && (
            <div className="diag-log">
              Server: {serverInfo.doctorsOnDuty} on duty · {serverInfo.activeCalls} active calls ·{' '}
              {serverInfo.queuedCalls} queued · ICE source: {serverInfo.iceSource || 'unknown'}
              {serverInfo.iceError ? ` (${serverInfo.iceError})` : ''} · ICE tiers:{' '}
              {(serverInfo.iceServers || []).map((s) => (s.secured ? 'TURN' : 'STUN')).join(' + ')}
            </div>
          )}
        </>
      )}
    </div>
  );
}
