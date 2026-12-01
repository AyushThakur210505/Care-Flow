/**
 * WebRTC ICE server configuration.
 *
 * STUN lets two peers discover their public addresses. TURN is the relay
 * fallback used when a direct peer-to-peer path is blocked (corporate /
 * college Wi-Fi, NAT, CGNAT) - which is exactly the case where a call
 * "connects" but shows no audio or video.
 *
 * Configure either:
 *   1. METERED_APP_NAME + METERED_API_KEY (free 20 GB/mo dynamic TURN API from metered.ca)
 *   2. TURN_HOST + TURN_USERNAME + TURN_CREDENTIAL (your own coturn / TURN server)
 */

// Public STUN servers (fast, no credentials)
const stunServer = {
  urls: [
    'stun:stun.l.google.com:19302',
    'stun:stun1.l.google.com:19302',
    'stun:stun2.l.google.com:19302',
    'stun:stun.cloudflare.com:3478',
  ],
};

// Legacy public OpenRelay fallback (kept as last resort when no TURN env vars are set)
const openRelayTurn = {
  urls: [
    'turn:openrelay.metered.ca:80',
    'turn:openrelay.metered.ca:443',
    'turn:openrelay.metered.ca:443?transport=tcp',
  ],
  username: 'openrelayproject',
  credential: 'openrelayproject',
};

function getStaticIceServers() {
  const servers = [stunServer];

  if (process.env.TURN_HOST) {
    const hosts = process.env.TURN_HOST.split(',')
      .map((h) => h.trim())
      .filter(Boolean);

    servers.push({
      urls: hosts.flatMap((host) => [
        `turn:${host}:${process.env.TURN_PORT || 3478}`,
        `turns:${host}:${process.env.TURNS_PORT || 5349}`,
      ]),
      username: process.env.TURN_USERNAME || '',
      credential: process.env.TURN_CREDENTIAL || '',
    });
  } else {
    servers.push(openRelayTurn);
  }

  return servers;
}

let cachedDynamicIce = null;
let cachedDynamicExpiresAt = 0;
let lastIceMeta = { source: 'fallback_openrelay', error: '' };

export async function fetchDynamicIceServers() {
  const meteredKey = process.env.METERED_API_KEY?.trim();
  const meteredDomain = (
    process.env.METERED_DOMAIN ||
    (process.env.METERED_APP_NAME ? `${process.env.METERED_APP_NAME}.metered.live` : '')
  ).trim();

  if (meteredKey && meteredDomain) {
    if (cachedDynamicIce && Date.now() < cachedDynamicExpiresAt) {
      lastIceMeta = { source: 'metered', error: '' };
      return cachedDynamicIce;
    }
    try {
      const host = meteredDomain.replace(/^https?:\/\//, '').replace(/\/+$/, '');
      const url = `https://${host}/api/v1/turn/credentials?apiKey=${encodeURIComponent(meteredKey)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) });
      if (res.ok) {
        const list = await res.json();
        if (Array.isArray(list) && list.length > 0) {
          const normalized = list.map((entry) => ({
            ...entry,
            urls: Array.isArray(entry.urls) ? entry.urls : [entry.urls].filter(Boolean),
          }));
          cachedDynamicIce = [stunServer, ...normalized];
          cachedDynamicExpiresAt = Date.now() + 10 * 60 * 1000;
          lastIceMeta = { source: 'metered', error: '' };
          console.log(`[ICE] Loaded ${normalized.length} Metered TURN/STUN servers from ${host}`);
          return cachedDynamicIce;
        }
        lastIceMeta = { source: 'fallback_openrelay', error: 'Metered returned empty ICE list' };
        console.warn('[ICE] Metered returned empty ICE list');
      } else {
        lastIceMeta = { source: 'fallback_openrelay', error: `Metered HTTP ${res.status}` };
        console.warn(`[ICE] Metered API returned HTTP ${res.status} for ${host}`);
      }
    } catch (err) {
      lastIceMeta = { source: 'fallback_openrelay', error: err.message };
      console.warn('[ICE] Metered dynamic TURN lookup failed, using static ICE config:', err.message);
    }
  } else if (process.env.TURN_HOST) {
    lastIceMeta = { source: 'custom_turn', error: '' };
  } else {
    lastIceMeta = { source: 'fallback_openrelay', error: 'METERED_DOMAIN / METERED_API_KEY not set in environment' };
    console.warn('[ICE] METERED_DOMAIN / METERED_API_KEY not set — using fallback STUN/OpenRelay');
  }

  return getStaticIceServers();
}

export function getIceMeta() {
  return lastIceMeta;
}

export function getIceServers() {
  return cachedDynamicIce || getStaticIceServers();
}

export default getStaticIceServers();
