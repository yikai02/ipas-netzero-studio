/**
 * Permanent zero-login cross-device sync backed by dedicated Cloudflare Worker + KV.
 * Strict CORS allowlist, zero 12h expiry, server-side conflict-free timestamp merging.
 */

import { DEFAULT_ROOM_ID, normalizeState, mergeState } from './storage.js';

const SYNC_ENDPOINT = 'https://ipas-netzero-sync.yikai02.workers.dev/api/state';
const POLL_INTERVAL_MS = 30_000;
const ROOM_RE = /^[a-zA-Z0-9_-]{4,64}$/;

export function isValidRoomId(roomId) {
  return ROOM_RE.test(String(roomId || '').trim());
}

export function createCloudSync({ getState, onRemoteState, onStatus }) {
  let active = false;
  let activeRoom = DEFAULT_ROOM_ID;
  let pushTimer = null;
  let pollTimer = null;
  let suppressPush = false;
  let visListener = null;

  function setStatus(status, detail = '') {
    if (typeof onStatus === 'function') onStatus(status, detail);
  }

  function stateSignature(st) {
    return JSON.stringify({
      r: st.records,
      s: st.stars,
      n: st.notes,
      m: st.mockHistory,
      rd: st.reading,
      rs: st.resume,
    });
  }

  function applyIncoming(incomingState, sourceLabel) {
    if (!incomingState || typeof incomingState !== 'object') return false;
    const local = normalizeState(getState());
    const merged = mergeState(local, incomingState);
    if (stateSignature(local) !== stateSignature(merged)) {
      suppressPush = true;
      try {
        onRemoteState(merged, sourceLabel);
      } finally {
        suppressPush = false;
      }
      return true;
    }
    return false;
  }

  async function pullNow() {
    if (!active) return false;
    try {
      const res = await fetch(`${SYNC_ENDPOINT}?room=${encodeURIComponent(activeRoom)}`, {
        method: 'GET',
        cache: 'no-store',
      });
      if (!res.ok) {
        setStatus('offline', res.status === 400 ? '房號格式不符' : '離線');
        return false;
      }
      const data = await res.json();
      setStatus('connected', '已連線');
      if (data && data.state) {
        applyIncoming(data.state, '雲端同步');
      }
      return true;
    } catch {
      setStatus('offline', '離線');
      return false;
    }
  }

  async function pushNow() {
    if (!active || suppressPush) return false;
    const payload = JSON.stringify({ state: normalizeState(getState()) });
    setStatus('syncing', '同步中');
    try {
      const res = await fetch(`${SYNC_ENDPOINT}?room=${encodeURIComponent(activeRoom)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
        keepalive: payload.length < 60000,
      });
      if (!res.ok) {
        setStatus('offline', res.status === 400 ? '房號格式不符' : '離線');
        return false;
      }
      const data = await res.json();
      setStatus('connected', '已同步');
      if (data && data.state) {
        applyIncoming(data.state, '雲端合併');
      }
      return true;
    } catch {
      setStatus('offline', '離線');
      return false;
    }
  }

  function schedulePush() {
    if (!active || suppressPush) return;
    clearTimeout(pushTimer);
    pushTimer = setTimeout(() => {
      pushNow();
    }, 650);
  }

  function start(roomId) {
    stop();
    activeRoom = String(roomId || DEFAULT_ROOM_ID).trim() || DEFAULT_ROOM_ID;
    active = true;
    setStatus('syncing', '連線中');
    pullNow();

    pollTimer = setInterval(() => {
      if (active && document.visibilityState === 'visible') {
        pullNow();
      }
    }, POLL_INTERVAL_MS);

    visListener = () => {
      if (active && document.visibilityState === 'visible') {
        pullNow();
      }
    };
    document.addEventListener('visibilitychange', visListener);
  }

  function stop() {
    active = false;
    clearTimeout(pushTimer);
    clearInterval(pollTimer);
    pollTimer = null;
    if (visListener) {
      document.removeEventListener('visibilitychange', visListener);
      visListener = null;
    }
  }

  function switchRoom(newRoomId) {
    start(newRoomId);
    pushNow();
  }

  async function resetCloud(freshState) {
    if (!active) return false;
    clearTimeout(pushTimer);
    setStatus('syncing', '清空中');
    try {
      const res = await fetch(`${SYNC_ENDPOINT}?room=${encodeURIComponent(activeRoom)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: normalizeState(freshState), reset: true }),
      });
      if (!res.ok) {
        setStatus('offline', res.status === 400 ? '房號格式不符' : '離線');
        return false;
      }
      setStatus('connected', '已同步');
      return true;
    } catch {
      setStatus('offline', '離線');
      return false;
    }
  }

  return {
    start,
    stop,
    switchRoom,
    schedulePush,
    pushNow,
    pullNow,
    resetCloud,
    getRoomId: () => activeRoom,
  };
}
