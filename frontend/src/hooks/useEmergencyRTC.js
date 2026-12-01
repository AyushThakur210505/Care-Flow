import { useCallback, useEffect, useRef, useState } from 'react';
import { getSocket } from '../utils/socket';
import api from '../utils/api';

// Fallback used if the backend ICE endpoint is unreachable
const FALLBACK_ICE_SERVERS = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
];

let cachedIceServers = null;
let cachedIceSource = 'unknown';
let cachedIceExpiresAt = 0;

/**
 * ICE servers come from the backend (GET /api/emergency/ice-servers) so a
 * private TURN relay can be configured in backend/.env without touching the
 * frontend. TURN is what makes video work when patient and doctor are on
 * different networks (college Wi-Fi, NAT, CGNAT).
 */
async function loadIceServers() {
  if (cachedIceServers && Date.now() < cachedIceExpiresAt) {
    return { iceServers: cachedIceServers, iceSource: cachedIceSource };
  }
  try {
    const { data } = await api.get('/emergency/ice-servers');
    if (Array.isArray(data?.iceServers) && data.iceServers.length > 0) {
      cachedIceServers = data.iceServers;
      cachedIceSource = data.iceSource || (data.configured ? 'metered' : 'fallback_openrelay');
      cachedIceExpiresAt = Date.now() + 5 * 60 * 1000;
      return { iceServers: cachedIceServers, iceSource: cachedIceSource };
    }
  } catch (err) {
    console.warn('Could not load ICE server config, using STUN fallback:', err.message);
  }
  return { iceServers: FALLBACK_ICE_SERVERS, iceSource: 'client_stun_fallback' };
}

/**
 * Real two-way WebRTC call for emergency consultations.
 *
 * role: 'caller' (patient) or 'callee' (doctor).
 * The caller initiates the SDP offer once the callee accepts (call:accepted);
 * all signaling travels through the backend Socket.io relay keyed by callId.
 */
export default function useEmergencyRTC({ callId, peerUserId, role, active }) {
  const [localStream, setLocalStream] = useState(null);
  const [remoteStream, setRemoteStream] = useState(null);
  const [remoteTrackStats, setRemoteTrackStats] = useState({ audio: 0, video: 0 });
  // 'idle' | 'negotiating' | 'connected' | 'reconnecting' | 'failed'
  const [peerStatus, setPeerStatus] = useState('idle');
  // 'good' | 'interfered' | 'dropped'
  const [quality, setQuality] = useState('good');
  const [mediaError, setMediaError] = useState('');

  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const remoteStreamRef = useRef(null);
  const pendingCandidatesRef = useRef([]);
  const pendingSignalsRef = useRef([]);
  const creatingPcPromiseRef = useRef(null);
  const startedRef = useRef(false);
  const iceRestartsRef = useRef(0);
  const doneRef = useRef(false);
  const msgCounterRef = useRef(0);
  const seenSignalIdsRef = useRef(new Set());
  const lastSeqRef = useRef(0);

  // Diagnostics surfaced to the calling modal
  const [iceState, setIceState] = useState('new'); // new|gathering|complete|failed
  const [iceConnectionState, setIceConnectionState] = useState('new');
  const [signalingState, setSignalingState] = useState('stable');
  const [iceSource, setIceSource] = useState('unknown');
  const [rtcError, setRtcError] = useState('');
  const [signalsSent, setSignalsSent] = useState(0);
  const [signalsReceived, setSignalsReceived] = useState(0);
  const [iceDetails, setIceDetails] = useState([]);
  const [hasTurn, setHasTurn] = useState(false);

  const sendSignal = useCallback(
    (data) => {
      if (!callId || !data) return;
      const msgId = `${role || 'peer'}-${Date.now()}-${++msgCounterRef.current}`;
      setSignalsSent((c) => c + 1);
      const socket = getSocket();
      if (socket?.connected && peerUserId) {
        socket.emit('webrtc:signal', { callId, toUserId: peerUserId, msgId, data });
      }
      // Always persist & relay through REST as a guaranteed fallback if Socket.io drops or misses
      api.post(`/emergency/${callId}/signal`, { msgId, data }).catch(() => {});
    },
    [callId, peerUserId, role]
  );

  const teardown = useCallback(() => {
    doneRef.current = true;
    creatingPcPromiseRef.current = null;
    if (pcRef.current) {
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.ontrack = null;
      pcRef.current.onicecandidate = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    remoteStreamRef.current = null;
    setRemoteStream(null);
    setRemoteTrackStats({ audio: 0, video: 0 });
    pendingCandidatesRef.current = [];
    pendingSignalsRef.current = [];
  }, []);

  const processSignalOnPc = useCallback(
    async (pc, data) => {
      if (!pc || doneRef.current || !data) return;

      try {
        if (data.offer) {
          if (pc.signalingState !== 'stable') {
            await pc.setLocalDescription({ type: 'rollback' }).catch(() => {});
          }
          await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
          for (const cand of pendingCandidatesRef.current) {
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }
          pendingCandidatesRef.current = [];
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendSignal({ answer: { type: answer.type, sdp: answer.sdp } });
          setPeerStatus((prev) => (prev === 'connected' ? prev : 'negotiating'));
        } else if (data.answer) {
          if (pc.signalingState === 'have-local-offer') {
            await pc.setRemoteDescription(new RTCSessionDescription(data.answer));
            for (const cand of pendingCandidatesRef.current) {
              await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
            }
            pendingCandidatesRef.current = [];
          }
        } else if (data.candidate) {
          if (pc.remoteDescription) {
            await pc.addIceCandidate(new RTCIceCandidate(data.candidate)).catch(() => {});
          } else {
            pendingCandidatesRef.current.push(data.candidate);
          }
        }
      } catch (err) {
        console.warn('WebRTC signaling error:', err.message);
      }
    },
    [sendSignal]
  );

  const createPeerConnection = useCallback(async () => {
    if (pcRef.current) return pcRef.current;
    if (doneRef.current) return null;
    if (creatingPcPromiseRef.current) return creatingPcPromiseRef.current;

    creatingPcPromiseRef.current = (async () => {
      let stream = localStreamRef.current;
      if (!stream && navigator.mediaDevices?.getUserMedia) {
        let lastMediaErr = null;
        const attempts = [
          {
            constraints: {
              video: true,
              audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
            },
            note: '',
          },
          { constraints: { video: true, audio: true }, note: '' },
          {
            constraints: { video: false, audio: true },
            note: 'Camera unavailable or in use by another tab — continuing with audio only.',
          },
          {
            constraints: { video: true, audio: false },
            note: 'Microphone unavailable — continuing with video only.',
          },
        ];

        for (const attempt of attempts) {
          try {
            stream = await navigator.mediaDevices.getUserMedia(attempt.constraints);
            if (attempt.note) setMediaError(attempt.note);
            break;
          } catch (err) {
            lastMediaErr = err;
          }
        }

        if (!stream && lastMediaErr) {
          const isDenied =
            lastMediaErr.name === 'NotAllowedError' || lastMediaErr.name === 'PermissionDeniedError';
          setMediaError(
            isDenied
              ? 'Camera/microphone permission is blocked in your browser. Click the site settings / lock icon next to the URL, allow Camera & Microphone, and reload.'
              : `Could not access camera/microphone (${lastMediaErr.name || 'device error'}). You can still receive audio/video from the other side.`
          );
        }

        if (stream) {
          stream.getTracks().forEach((t) => {
            t.enabled = true;
          });
          localStreamRef.current = stream;
          setLocalStream(stream);
        }
      }

      const { iceServers, iceSource: loadedSource } = await loadIceServers();
      if (doneRef.current) {
        stream?.getTracks().forEach((t) => t.stop());
        return null;
      }
      setIceSource(loadedSource);
      setHasTurn(
        iceServers.some((s) => {
          const urls = Array.isArray(s.urls) ? s.urls : [s.urls].filter(Boolean);
          return urls.some((u) => String(u).startsWith('turn'));
        })
      );

      let pc;
      try {
        pc = new RTCPeerConnection({ iceServers });
      } catch (err) {
        setRtcError(`ICE config fallback: ${err.message}`);
        pc = new RTCPeerConnection({ iceServers: FALLBACK_ICE_SERVERS });
      }

      const hasAudio = Boolean(stream?.getAudioTracks().length);
      const hasVideo = Boolean(stream?.getVideoTracks().length);
      if (stream) {
        stream.getTracks().forEach((track) => pc.addTrack(track, stream));
      }
      // Ensure caller's offer includes audio & video m-lines even if local hardware is missing
      if (role === 'caller') {
        if (!hasAudio) {
          try { pc.addTransceiver('audio', { direction: 'recvonly' }); } catch { /* noop */ }
        }
        if (!hasVideo) {
          try { pc.addTransceiver('video', { direction: 'recvonly' }); } catch { /* noop */ }
        }
      }

      pc.ontrack = (event) => {
        if (!remoteStreamRef.current) {
          remoteStreamRef.current = new MediaStream();
        }
        const stream = remoteStreamRef.current;
        const incomingTracks =
          event.streams && event.streams[0]
            ? event.streams[0].getTracks()
            : event.track
            ? [event.track]
            : [];

        for (const track of incomingTracks) {
          if (!stream.getTracks().some((t) => t.id === track.id)) {
            stream.addTrack(track);
          }
        }

        // Keep the single stable MediaStream reference so <video>/<audio> never abort mid-play
        setRemoteStream(stream);
        setRemoteTrackStats({
          audio: stream.getAudioTracks().length,
          video: stream.getVideoTracks().length,
        });
      };

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          const candidate = event.candidate.candidate || '';
          const type = candidate.includes('relay')
            ? 'TURN'
            : candidate.includes('srflx')
            ? 'STUN'
            : 'host';
          setIceDetails((prev) => [...prev.slice(-9), { type, at: new Date().toLocaleTimeString() }]);
          sendSignal({
            candidate: event.candidate.toJSON ? event.candidate.toJSON() : event.candidate,
          });
        } else {
          setIceState('complete');
        }
      };

      pc.onicegatheringstatechange = () => {
        setIceState(pc.iceGatheringState);
      };

      pc.onsignalingstatechange = () => {
        setSignalingState(pc.signalingState);
      };

      pc.oniceconnectionstatechange = () => {
        const state = pc.iceConnectionState;
        setIceConnectionState(state);
        if (state === 'failed') setIceState('failed');
        if (state === 'disconnected') setIceState('reconnecting');
      };

      pc.onconnectionstatechange = () => {
        const state = pc.connectionState;
        if (doneRef.current) return;
        if (state === 'connected') {
          setPeerStatus('connected');
          setQuality('good');
        } else if (state === 'connecting') {
          setPeerStatus((prev) => (prev === 'connected' ? 'reconnecting' : 'negotiating'));
        } else if (state === 'disconnected') {
          setPeerStatus('reconnecting');
          setQuality((q) => (q === 'good' ? 'interfered' : q));
          try {
            pc.restartIce();
          } catch {
            /* noop */
          }
        } else if (state === 'failed') {
          if (iceRestartsRef.current < 2) {
            iceRestartsRef.current += 1;
            setPeerStatus('reconnecting');
            setQuality('interfered');
            try {
              pc.restartIce();
              return;
            } catch {
              /* fall through */
            }
          }
          setPeerStatus('failed');
          setQuality('dropped');
        }
      };

      pcRef.current = pc;

      // Flush any early offer/ICE signals that arrived while getUserMedia / ICE config was loading
      while (pendingSignalsRef.current.length > 0 && !doneRef.current) {
        const nextSignal = pendingSignalsRef.current.shift();
        await processSignalOnPc(pc, nextSignal);
      }

      return pc;
    })();

    try {
      return await creatingPcPromiseRef.current;
    } finally {
      creatingPcPromiseRef.current = null;
    }
  }, [processSignalOnPc, sendSignal]);

  const handleSignal = useCallback(
    async (data, msgId = '') => {
      if (doneRef.current || !data) return;
      if (msgId) {
        if (seenSignalIdsRef.current.has(msgId)) return;
        seenSignalIdsRef.current.add(msgId);
      }
      setSignalsReceived((c) => c + 1);
      const pc = pcRef.current;
      if (!pc) {
        pendingSignalsRef.current.push(data);
        return;
      }
      await processSignalOnPc(pc, data);
    },
    [processSignalOnPc]
  );

  // Caller creates the offer (after the callee has accepted)
  const beginAsCaller = useCallback(async () => {
    if (startedRef.current) return;
    startedRef.current = true;
    const pc = await createPeerConnection();
    if (!pc || doneRef.current) return;
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      sendSignal({ offer: { type: offer.type, sdp: offer.sdp } });
      setPeerStatus('negotiating');
    } catch (err) {
      console.warn('Failed to create offer:', err.message);
      setPeerStatus('failed');
      setQuality('dropped');
    }
  }, [createPeerConnection, sendSignal]);

  // Callee prepares to receive the offer
  const beginAsCallee = useCallback(async () => {
    if (startedRef.current) return;
    startedRef.current = true;
    setPeerStatus('negotiating');
    await createPeerConnection();
  }, [createPeerConnection]);

  // Subscribe to signaling for this call as soon as callId exists so early offers are buffered, never dropped
  useEffect(() => {
    if (!callId) return undefined;
    const socket = getSocket();
    if (!socket) return undefined;

    const onSignal = (msg) => {
      if (String(msg?.callId) !== String(callId)) return;
      handleSignal(msg.data, msg.msgId);
    };

    socket.on('webrtc:signal', onSignal);
    return () => {
      socket.off('webrtc:signal', onSignal);
    };
  }, [callId, handleSignal]);

  // REST signaling poll fallback (guarantees SDP/ICE delivery even if Socket.io drops on Render)
  useEffect(() => {
    if (!active || !callId) return undefined;
    let cancelled = false;

    const pollSignals = async () => {
      if (cancelled || doneRef.current) return;
      try {
        const { data } = await api.get(`/emergency/${callId}/signals?after=${lastSeqRef.current}`);
        if (cancelled || doneRef.current) return;
        const list = Array.isArray(data?.signals) ? data.signals : [];
        for (const sig of list) {
          if (sig.seq > lastSeqRef.current) lastSeqRef.current = sig.seq;
          await handleSignal(sig.data, sig.msgId || `seq-${sig.seq}`);
        }
      } catch {
        /* ignore transient poll failures */
      }
    };

    pollSignals();
    const delayMs = peerStatus === 'connected' ? 4000 : 1200;
    const timer = setInterval(pollSignals, delayMs);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [active, callId, peerStatus, handleSignal]);

  // Full cleanup when the modal unmounts (reset doneRef on mount for React StrictMode)
  useEffect(() => {
    doneRef.current = false;
    return teardown;
  }, [teardown]);

  const setMicEnabled = useCallback(
    (enabled) => {
      localStreamRef.current?.getAudioTracks().forEach((t) => {
        t.enabled = enabled;
      });
    },
    []
  );

  const setVideoEnabled = useCallback(
    (enabled) => {
      localStreamRef.current?.getVideoTracks().forEach((t) => {
        t.enabled = enabled;
      });
    },
    []
  );

  return {
    localStream,
    remoteStream,
    remoteTrackStats,
    peerStatus,
    quality,
    mediaError,
    rtcError,
    iceState,
    iceConnectionState,
    signalingState,
    iceSource,
    signalsSent,
    signalsReceived,
    iceDetails,
    hasTurn,
    beginAsCaller,
    beginAsCallee,
    setMicEnabled,
    setVideoEnabled,
    teardown,
  };
}
