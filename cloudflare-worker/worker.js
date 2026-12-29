/**
 * Dedicated Cloudflare Worker + KV backend for iPAS Net-Zero Studio cross-device sync.
 * Strict CORS allowlist, zero expiry, server-side conflict-free timestamp merging.
 */

const ALLOWED_ORIGINS = new Set([
  'https://yikai02.github.io',
  'http://127.0.0.1:8765',
  'http://127.0.0.1:8766',
  'http://localhost:8765',
  'http://localhost:8766',
]);

const DEFAULT_ROOM = 'kyle-ipas-netzero-2027';
const ROOM_RE = /^[a-zA-Z0-9_-]{4,64}$/;
const MAX_PAYLOAD_BYTES = 512 * 1024;

function corsHeaders(request) {
  const origin = request.headers.get('Origin') || '';
  const allowOrigin = ALLOWED_ORIGINS.has(origin) ? origin : 'https://yikai02.github.io';
  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
}

function jsonResp(request, data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...corsHeaders(request),
    },
  });
}

function parseRoom(url) {
  const raw = (url.searchParams.get('room') || DEFAULT_ROOM).trim();
  if (!ROOM_RE.test(raw)) return null;
  return raw;
}

function mergeByTimestamp(aMap, bMap) {
  const out = { ...(aMap && typeof aMap === 'object' ? aMap : {}) };
  const inc = bMap && typeof bMap === 'object' ? bMap : {};
  for (const [k, v] of Object.entries(inc)) {
    if (!(k in out)) {
      out[k] = v;
      continue;
    }
    const tsA = out[k] && typeof out[k] === 'object' ? (out[k].updatedAt || 0) : 0;
    const tsB = v && typeof v === 'object' ? (v.updatedAt || 0) : 0;
    if (tsB >= tsA) out[k] = v;
  }
  return out;
}

function mergeStates(localRaw, incomingRaw) {
  if (!localRaw || typeof localRaw !== 'object') return incomingRaw;
  if (!incomingRaw || typeof incomingRaw !== 'object') return localRaw;

  const merged = { version: 1 };
  merged.records = mergeByTimestamp(localRaw.records, incomingRaw.records);
  merged.stars = mergeByTimestamp(localRaw.stars, incomingRaw.stars);
  merged.notes = mergeByTimestamp(localRaw.notes, incomingRaw.notes);

  const histMap = new Map();
  for (const item of [...(localRaw.mockHistory || []), ...(incomingRaw.mockHistory || [])]) {
    if (!item || !item.id) continue;
    const prev = histMap.get(item.id);
    if (!prev || (item.finishedAt || 0) >= (prev.finishedAt || 0)) {
      histMap.set(item.id, item);
    }
  }
  merged.mockHistory = [...histMap.values()]
    .sort((a, b) => (b.finishedAt || 0) - (a.finishedAt || 0))
    .slice(0, 60);

  const lr = localRaw.reading || {};
  const ir = incomingRaw.reading || {};
  const useIR = (ir.updatedAt || 0) >= (lr.updatedAt || 0);
  merged.reading = {
    lastChapterId: useIR ? (ir.lastChapterId || 'ch0-roadmap') : (lr.lastChapterId || 'ch0-roadmap'),
    lastSectionId: useIR ? (ir.lastSectionId || '') : (lr.lastSectionId || ''),
    completedChapters: mergeByTimestamp(lr.completedChapters, ir.completedChapters),
    updatedAt: Math.max(lr.updatedAt || 0, ir.updatedAt || 0),
  };

  const lrs = localRaw.resume || {};
  const irs = incomingRaw.resume || {};
  merged.resume = (irs.updatedAt || 0) >= (lrs.updatedAt || 0) ? { ...irs } : { ...lrs };

  merged.settings = (incomingRaw.updatedAt || 0) >= (localRaw.updatedAt || 0)
    ? { ...(localRaw.settings || {}), ...(incomingRaw.settings || {}) }
    : { ...(incomingRaw.settings || {}), ...(localRaw.settings || {}) };

  merged.updatedAt = Math.max(
    localRaw.updatedAt || 0,
    incomingRaw.updatedAt || 0,
    merged.reading.updatedAt || 0,
    merged.resume.updatedAt || 0
  );
  return merged;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(request) });
    }

    if (url.pathname === '/api/health' && request.method === 'GET') {
      return jsonResp(request, { ok: true, service: 'ipas-netzero-sync' });
    }

    if (url.pathname === '/api/state') {
      const room = parseRoom(url);
      if (!room) {
        return jsonResp(request, { ok: false, error: 'Invalid room ID' }, 400);
      }
      const kvKey = `room:${room}`;

      if (request.method === 'GET') {
        const stored = await env.SYNC_KV.get(kvKey, { type: 'json' });
        return jsonResp(request, {
          ok: true,
          room,
          updatedAt: stored ? (stored.updatedAt || 0) : 0,
          state: stored || null,
        });
      }

      if (request.method === 'POST') {
        const rawText = await request.text();
        if (rawText.length > MAX_PAYLOAD_BYTES) {
          return jsonResp(request, { ok: false, error: 'Payload too large' }, 413);
        }
        let body;
        try {
          body = JSON.parse(rawText);
        } catch {
          return jsonResp(request, { ok: false, error: 'Invalid JSON' }, 400);
        }
        if (!body || typeof body.state !== 'object' || body.state === null) {
          return jsonResp(request, { ok: false, error: 'Missing state object' }, 400);
        }

        const existing = await env.SYNC_KV.get(kvKey, { type: 'json' });
        const resultState = body.reset === true ? body.state : mergeStates(existing, body.state);
        await env.SYNC_KV.put(kvKey, JSON.stringify(resultState));
        return jsonResp(request, {
          ok: true,
          room,
          reset: body.reset === true,
          updatedAt: resultState.updatedAt || Date.now(),
          state: resultState,
        });
      }
    }

    return jsonResp(request, { ok: false, error: 'Not found' }, 404);
  },
};
