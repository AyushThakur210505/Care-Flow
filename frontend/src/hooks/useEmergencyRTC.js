import { useCallback, useEffect, useRef, useState } from 'react';
import { getSocket } from '../utils/socket';
import api from '../utils/api';

// Fallback used if the backend ICE endpoint is unreachable
const FALLBACK_ICE_SERVERS = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
];

let cachedIceServers = null;

/**
 * ICE servers come from the backend (GET /api/emergency/ice-servers) so a
 * private TURN relay can be configured in backend/.env without touching the
 * frontend. TURN is what makes video work when patient and doctor are on
 * different networks (college Wi-Fi, NAT, CGNAT).
 */
async function loadIceServers() {
  if (cachedIceServers) return cachedIceServers;
  try {
    const { data } = await api.get('/emergency/ice-servers');
    if (Array.isArray(data?.iceServers) && data.iceServers.length > 0) {
      cachedIceServers = data.iceServers;
      return cachedIceServers;
    }
  } catch (err) {
    console.warn('Could not load ICE server config, using STUN fallback:', err.message);
  }
  cachedIceServers = FALLBACK_ICE_SERVERS;
  return cachedIceServers;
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
  // 'idle' | 'negotiating' | 'connected' | 'reconnecting' | 'failed'
  const [peerStatus, setPeerStatus] = useState('idle');
  // 'good' | 'interfered' | 'dropped'
  const [quality, setQuality] = useState('good');
  const [mediaError, setMediaError] = useState('');

  const pcRef = useRef(null);
  const localStreamRef = useRef(null);
  const pendingCandidatesRef = useRef([]);
  const startedRef = useRef(false);
  const iceRestartsRef = useRef(0);
  const doneRef = useRef(false);

  // Diagnostics surfaced to the calling modal
  const [iceState, setIceState] = useState('new'); // new|gathering|complete|failed
  const [iceDetails, setIceDetails] = useState([]);
  const [hasTurn, setHasTurn] = useState(false);

  const sendSignal = useCallback(
    (data) => {
      const socket = getSocket();
      if (socket && peerUserId) {
        socket.emit('webrtc:signal', { callId, toUserId: peerUserId, data });
      }
    },
    [callId, peerUserId]
  );

  const teardown = useCallback(() => {
    doneRef.current = true;
    if (pcRef.current) {
      pcRef.current.onconnectionstatechange = null;
      pcRef.current.close();
      pcRef.current = null;
    }
    if (localStreamRef.current) {
      localStreamRef.current.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;
    }
    pendingCandidatesRef.current = [];
  }, []);

  const createPeerConnection = useCallback(async () => {
    if (pcRef.current || doneRef.current) return pcRef.current;

    let stream = localStreamRef.current;
    if (!stream) {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
        localStreamRef.current = stream;
        setLocalStream(stream);
      } catch (err) {
        setMediaError(
          'Camera/microphone access was denied. You can still stay in the call, but the other side will not see or hear you.'
        );
      }
    }

    const iceServers = await loadIceServers();
    if (doneRef.current) return null;
    setHasTurn(iceServers.some((s) => (s.urls || []).some((u) => u.startsWith('turn'))));

    const pc = new RTCPeerConnection({ iceServers });
    pcRef.current = pc;

    if (stream) {
      stream.getTracks().forEach((track) => pc.addTrack(track, stream));
    }

    pc.ontrack = (event) => {
      if (event.streams && event.streams[0]) {
        setRemoteStream(event.streams[0]);
      }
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
        sendSignal({ candidate: event.candidate });
      } else {
        setIceState('complete');
      }
    };

    pc.onicegatheringstatechange = () => {
      setIceState(pc.iceGatheringState);
    };

    pc.oniceconnectionstatechange = () => {
      const state = pc.iceConnectionState;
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

    return pc;
  }, [sendSignal]);

  const handleSignal = useCallback(
    async (data) => {
      const pc = pcRef.current;
      if (!pc || doneRef.current) return;

      try {
        if (data.offer) {
          await pc.setRemoteDescription(new RTCSessionDescription(data.offer));
          for (const cand of pendingCandidatesRef.current) {
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }
          pendingCandidatesRef.current = [];
          const answer = await pc.createAnswer();
          await pc.setLocalDescription(answer);
          sendSignal({ answer });
          setPeerStatus((prev) => (prev === 'connected' ? prev : 'negotiating'));
        } else if (data.answer) {
          await pc.setRemoteDescription(new RTCSessionDescription(data.answer));
          for (const cand of pendingCandidatesRef.current) {
            await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
          }
          pendingCandidatesRef.current = [];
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

  // Caller creates the offer (after the callee has accepted)
  const beginAsCaller = useCallback(async () => {
    if (startedRef.current) return;
    startedRef.current = true;
    const pc = await createPeerConnection();
    if (!pc || doneRef.current) return;
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      sendSignal({ offer });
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
    await createPeerConnection();
    setPeerStatus('negotiating');
  }, [createPeerConnection]);

  // Subscribe to signaling for this call
  useEffect(() => {
    if (!active || !callId) return undefined;
    const socket = getSocket();
    if (!socket) return undefined;

    const onSignal = (msg) => {
      if (String(msg?.callId) !== String(callId)) return;
      handleSignal(msg.data);
    };

    socket.on('webrtc:signal', onSignal);
    return () => {
      socket.off('webrtc:signal', onSignal);
    };
  }, [active, callId, handleSignal]);

  // Full cleanup when the modal unmounts
  useEffect(() => teardown, [teardown]);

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
    peerStatus,
    quality,
    mediaError,
    iceState,
    iceDetails,
    hasTurn,
    beginAsCaller,
    beginAsCallee,
    setMicEnabled,
    setVideoEnabled,
    teardown,
  };
}
