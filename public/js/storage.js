/**
 * Local-first storage, dedup mastery mirroring & symmetric cross-device sync.
 */

export const STORAGE_KEY = 'ipas_netzero_studio_v1';
export const DEFAULT_ROOM_ID = 'kyle-ipas-netzero-2027';

export function createDefaultState() {
  return {
    version: 1,
    records: {},
    stars: {},
    notes: {},
    mockHistory: [],
    reading: {
      lastChapterId: 'ch0-roadmap',
      lastSectionId: '',
      completedChapters: {},
      updatedAt: 0,
    },
    resume: {
      lastTab: 'guide',
      practiceKey: '',
      practiceFilters: null,
      sheetPage: 0,
      updatedAt: 0,
    },
    settings: {
      theme: 'system',
      level: '初級',
      examDate: '2027-05-22',
      examLabel: '116年第1梯次（初級）',
      viewMode: 'focus',
      source: 'official',
      dedup: true,
      hideOutdated: true,
      roomId: DEFAULT_ROOM_ID,
    },
    updatedAt: 0,
  };
}

export function normalizeState(raw) {
  const def = createDefaultState();
  if (!raw || typeof raw !== 'object') return def;
  const rawReading = raw.reading && typeof raw.reading === 'object' ? raw.reading : {};
  const rawResume = raw.resume && typeof raw.resume === 'object' ? raw.resume : {};
  return {
    version: 1,
    records: raw.records && typeof raw.records === 'object' ? { ...raw.records } : {},
    stars: raw.stars && typeof raw.stars === 'object' ? { ...raw.stars } : {},
    notes: raw.notes && typeof raw.notes === 'object' ? { ...raw.notes } : {},
    mockHistory: Array.isArray(raw.mockHistory) ? raw.mockHistory.slice(0, 60) : [],
    reading: {
      lastChapterId: typeof rawReading.lastChapterId === 'string' && rawReading.lastChapterId ? rawReading.lastChapterId : def.reading.lastChapterId,
      lastSectionId: typeof rawReading.lastSectionId === 'string' ? rawReading.lastSectionId : '',
      completedChapters: rawReading.completedChapters && typeof rawReading.completedChapters === 'object' ? { ...rawReading.completedChapters } : {},
      updatedAt: Number.isFinite(rawReading.updatedAt) ? rawReading.updatedAt : 0,
    },
    resume: {
      lastTab: ['guide', 'practice', 'mock', 'weakness', 'export'].includes(rawResume.lastTab) ? rawResume.lastTab : def.resume.lastTab,
      practiceKey: typeof rawResume.practiceKey === 'string' ? rawResume.practiceKey : '',
      practiceFilters: rawResume.practiceFilters && typeof rawResume.practiceFilters === 'object' ? { ...rawResume.practiceFilters } : null,
      sheetPage: Number.isFinite(rawResume.sheetPage) ? Math.max(0, Math.floor(rawResume.sheetPage)) : 0,
      updatedAt: Number.isFinite(rawResume.updatedAt) ? rawResume.updatedAt : 0,
    },
    settings: {
      ...def.settings,
      ...(raw.settings && typeof raw.settings === 'object' ? raw.settings : {}),
    },
    updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : 0,
  };
}

export function loadState(storage = globalThis.localStorage) {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    return normalizeState(JSON.parse(raw));
  } catch {
    return createDefaultState();
  }
}

export function saveState(state, storage = globalThis.localStorage) {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/**
 * Apply an updated record onto a question AND mirror its mastery state
 * across duplicate peers in the same dedupGroup so users never re-drill
 * an identical question after mastering it.
 */
export function applyRecordWithDedup(state, question, updatedRecord) {
  state.records[question.k] = updatedRecord;
  state.updatedAt = Math.max(state.updatedAt || 0, updatedRecord.updatedAt || Date.now());

  if (Array.isArray(question.dupPeers) && question.dupPeers.length > 0) {
    for (const peerKey of question.dupPeers) {
      const existing = state.records[peerKey] || {
        mastery: 0,
        rightCount: 0,
        wrongCount: 0,
        peekCount: 0,
        attempts: 0,
        lastAnswer: '',
        lastOutcome: '',
        nextReviewAt: 0,
        updatedAt: 0,
      };
      state.records[peerKey] = {
        ...existing,
        mastery: updatedRecord.mastery,
        nextReviewAt: updatedRecord.nextReviewAt,
        lastOutcome: updatedRecord.lastOutcome,
        mirroredFrom: question.k,
        updatedAt: updatedRecord.updatedAt,
      };
    }
  }
  return state;
}

export function toggleStar(state, questionKey, nowMs = Date.now()) {
  const prev = state.stars[questionKey];
  if (prev && prev.on) {
    state.stars[questionKey] = { on: false, updatedAt: nowMs };
  } else {
    state.stars[questionKey] = { on: true, updatedAt: nowMs };
  }
  state.updatedAt = nowMs;
  return state.stars[questionKey].on;
}

export function isStarred(state, questionKey) {
  const val = state.stars[questionKey];
  if (typeof val === 'boolean') return val;
  return Boolean(val && val.on);
}

export function setNote(state, questionKey, text, nowMs = Date.now()) {
  const trimmed = String(text ?? '');
  state.notes[questionKey] = { text: trimmed, updatedAt: nowMs };
  state.updatedAt = nowMs;
  return state.notes[questionKey];
}

export function getNoteText(state, questionKey) {
  const val = state.notes[questionKey];
  if (typeof val === 'string') return val;
  return val && typeof val.text === 'string' ? val.text : '';
}

/**
 * Conflict-free merge by per-item updatedAt timestamp.
 */
export function mergeState(localRaw, incomingRaw) {
  const local = normalizeState(localRaw);
  const incoming = normalizeState(incomingRaw);
  const merged = createDefaultState();

  const recKeys = new Set([...Object.keys(local.records), ...Object.keys(incoming.records)]);
  for (const k of recKeys) {
    const a = local.records[k];
    const b = incoming.records[k];
    if (a && !b) merged.records[k] = a;
    else if (!a && b) merged.records[k] = b;
    else {
      merged.records[k] = (b.updatedAt || 0) >= (a.updatedAt || 0) ? b : a;
    }
  }

  const starKeys = new Set([...Object.keys(local.stars), ...Object.keys(incoming.stars)]);
  for (const k of starKeys) {
    const a = typeof local.stars[k] === 'boolean' ? { on: local.stars[k], updatedAt: 0 } : local.stars[k];
    const b = typeof incoming.stars[k] === 'boolean' ? { on: incoming.stars[k], updatedAt: 0 } : incoming.stars[k];
    if (a && !b) merged.stars[k] = a;
    else if (!a && b) merged.stars[k] = b;
    else {
      merged.stars[k] = (b.updatedAt || 0) >= (a.updatedAt || 0) ? b : a;
    }
  }

  const noteKeys = new Set([...Object.keys(local.notes), ...Object.keys(incoming.notes)]);
  for (const k of noteKeys) {
    const a = typeof local.notes[k] === 'string' ? { text: local.notes[k], updatedAt: 0 } : local.notes[k];
    const b = typeof incoming.notes[k] === 'string' ? { text: incoming.notes[k], updatedAt: 0 } : incoming.notes[k];
    if (a && !b) merged.notes[k] = a;
    else if (!a && b) merged.notes[k] = b;
    else {
      merged.notes[k] = (b.updatedAt || 0) >= (a.updatedAt || 0) ? b : a;
    }
  }

  const histMap = new Map();
  for (const item of [...local.mockHistory, ...incoming.mockHistory]) {
    if (!item || !item.id) continue;
    if (!histMap.has(item.id) || (item.finishedAt || 0) >= (histMap.get(item.id).finishedAt || 0)) {
      histMap.set(item.id, item);
    }
  }
  merged.mockHistory = [...histMap.values()]
    .sort((a, b) => (b.finishedAt || 0) - (a.finishedAt || 0))
    .slice(0, 60);

  // Merge reading position by updatedAt; completedChapters per chapter id by updatedAt
  const useIncomingReading = (incoming.reading.updatedAt || 0) >= (local.reading.updatedAt || 0);
  const completedKeys = new Set([
    ...Object.keys(local.reading.completedChapters || {}),
    ...Object.keys(incoming.reading.completedChapters || {}),
  ]);
  const completedChapters = {};
  for (const ck of completedKeys) {
    const a = local.reading.completedChapters[ck];
    const b = incoming.reading.completedChapters[ck];
    const normA = typeof a === 'boolean' ? { done: a, updatedAt: 0 } : a;
    const normB = typeof b === 'boolean' ? { done: b, updatedAt: 0 } : b;
    if (normA && !normB) completedChapters[ck] = normA;
    else if (!normA && normB) completedChapters[ck] = normB;
    else completedChapters[ck] = (normB.updatedAt || 0) >= (normA.updatedAt || 0) ? normB : normA;
  }
  merged.reading = {
    lastChapterId: useIncomingReading ? incoming.reading.lastChapterId : local.reading.lastChapterId,
    lastSectionId: useIncomingReading ? incoming.reading.lastSectionId : local.reading.lastSectionId,
    completedChapters,
    updatedAt: Math.max(local.reading.updatedAt || 0, incoming.reading.updatedAt || 0),
  };

  // Merge auto-resume state by updatedAt
  merged.resume = (incoming.resume.updatedAt || 0) >= (local.resume.updatedAt || 0)
    ? { ...incoming.resume }
    : { ...local.resume };

  merged.settings = (incoming.updatedAt || 0) > (local.updatedAt || 0)
    ? { ...local.settings, ...incoming.settings }
    : { ...incoming.settings, ...local.settings };

  merged.updatedAt = Math.max(
    local.updatedAt || 0,
    incoming.updatedAt || 0,
    merged.reading.updatedAt || 0,
    merged.resume.updatedAt || 0
  );
  return merged;
}

function utf8ToBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 1) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUtf8(b64url) {
  const padded = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
  const bin = atob(padded);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeSyncCode(state) {
  const payload = normalizeState(state);
  return `IPAS1.${utf8ToBase64Url(JSON.stringify(payload))}`;
}

export function decodeSyncCode(input) {
  const text = String(input || '').trim();
  if (!text) throw new Error('同步碼不可為空白');
  if (text.startsWith('{')) {
    return normalizeState(JSON.parse(text));
  }
  if (text.startsWith('IPAS1.')) {
    return normalizeState(JSON.parse(base64UrlToUtf8(text.slice(6))));
  }
  // Also tolerate raw URL containing #sync=...
  const hashIdx = text.indexOf('#sync=');
  if (hashIdx !== -1) {
    const token = decodeURIComponent(text.slice(hashIdx + 6).split('&')[0]);
    return decodeSyncCode(token);
  }
  throw new Error('同步碼格式不正確（請貼上 IPAS1. 開頭同步碼或備份 JSON）');
}
