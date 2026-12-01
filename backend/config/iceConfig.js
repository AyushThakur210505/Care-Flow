/**
 * WebRTC ICE server configuration.
 *
 * STUN lets two peers discover their public addresses. TURN is the relay
 * fallback used when a direct peer-to-peer path is blocked (corporate /
 * college Wi-Fi, NAT, CGNAT) - which is exactly the case where a call
 * "connects" but shows no audio or video.
 *
 * Configure a real TURN server in backend/.env (see .env.example). The
 * free OpenRelay project (https://openrelay.metered.ca) is used as a
 * zero-config fallback so cross-network calls work out of the box.
 */

// Google public STUN (fast, no credentials)
const stunServer = {
  urls: [
    'stun:stun.l.google.com:19302',
    'stun:stun1.l.google.com:19302',
    'stun:stun2.l.google.com:19302',
  ],
};

// OpenRelay free TURN (open, rate-limited — good enough for demos/viva)
const openRelayTurn = {
  urls: [
    'turn:openrelay.metered.ca:80',
    'turn:openrelay.metered.ca:443',
    'turn:openrelay.metered.ca:443?transport=tcp',
  ],
  username: 'openrelayproject',
  credential: 'openrelayproject',
};

const ICE_SERVERS = [stunServer];

// Own TURN server takes precedence over the free public relay when configured
if (process.env.TURN_HOST) {
  const hosts = process.env.TURN_HOST.split(',')
    .map((h) => h.trim())
    .filter(Boolean);

  ICE_SERVERS.push({
    urls: hosts.flatMap((host) => [
      `turn:${host}:${process.env.TURN_PORT || 3478}`,
      `turns:${host}:${process.env.TURNS_PORT || 5349}`,
    ]),
    username: process.env.TURN_USERNAME || '',
    credential: process.env.TURN_CREDENTIAL || '',
  });
} else {
  ICE_SERVERS.push(openRelayTurn);
}

export function getIceServers() {
  return ICE_SERVERS;
}

export default ICE_SERVERS;
