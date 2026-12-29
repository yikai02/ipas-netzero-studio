import {
  EXAM_PRESETS,
  SUBJECT_NAMES,
  TAG_LABELS,
  SOURCE_LABELS,
  ALERT_LABELS,
  normalizeAnswer,
  gradeQuestion,
  updateMastery,
  evaluateMockExam,
  filterQuestions,
  computeTopicDiagnostics,
  buildMockPaper,
  daysUntilDate,
  isDueForReview,
} from './quiz-engine.js';

import {
  STORAGE_KEY,
  DEFAULT_ROOM_ID,
  createDefaultState,
  loadState,
  saveState,
  applyRecordWithDedup,
  toggleStar,
  isStarred,
  setNote,
  getNoteText,
  mergeState,
  encodeSyncCode,
  decodeSyncCode,
} from './storage.js';

import { createCloudSync, isValidRoomId } from './cloud-sync.js';

const SENIOR_ERRATA_PDF =
  'https://www.ipas.org.tw/api/proxy/uploads/certification_resource/ca7c798fe06a4ec8a97d5b72cd741963/iPAS%E6%B7%A8%E9%9B%B6%E7%A2%B3%E8%A6%8F%E5%8A%83%E7%AE%A1%E7%90%86%E5%B8%AB%EF%BC%88%E4%B8%AD%E7%B4%9A%E8%83%BD%E5%8A%9B%E9%91%91%E5%AE%9A%EF%BC%89%E5%AD%B8%E7%BF%92%E6%8C%87%E5%BC%95%E5%8B%98%E8%AA%A4%E8%A1%A8_20260327151611.pdf';

const OFFICIAL_PDF_BASE =
  'https://www.ipas.org.tw/api/proxy/uploads/certification_resource/ca7c798fe06a4ec8a97d5b72cd741963/';
const MOCK_SESSION_KEY = 'ipas_netzero_mock_session_v1';
const LETTERS = ['A', 'B', 'C', 'D'];
const SHEET_PAGE_SIZE = 20;

const ICONS = {
  sun: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"></path></svg>',
  moon: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>',
  starOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>',
  starOn: '<svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>',
  print: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>',
  download: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="7 10 12 15 17 10"></polyline><line x1="12" y1="15" x2="12" y2="3"></line></svg>',
};

const app = {
  bank: null,
  audit: null,
  guide: null,
  byKey: new Map(),
  state: loadState(),
  tab: 'guide',
  activeChapterId: 'ch0-roadmap',
  pendingScrollSectionId: '',
  resumeBannerText: '',
  guideObserver: null,
  guideScrollTimer: null,
  syncStatus: 'syncing',
  syncDetail: '連線中',
  cloudSync: null,
  // Active practice filters (level/source/dedup/hideOutdated mirrored from settings)
  filters: {
    subject: '',
    topic: '',
    topicCodes: [],
    tag: '',
    paperId: '',
    status: 'all',
    search: '',
    multiOnly: false,
    hasAlert: false,
  },
  // Transient per-session practice state (never confuses persisted history)
  filtered: [],
  focusIdx: 0,
  sheetPage: 0,
  drafts: {},       // { [k]: 'AB' }
  submitted: {},    // { [k]: { correct, outcome, expected, selected } }
  revealed: {},     // { [k]: true }
  // Weakness queue tab
  queueTab: 'due',
  // Mock exam state
  mock: null,       // { id, level, mode, subjects, sections:[{subject, questions}], currentSection, currentIdx, answers:{}, flags:{}, remainingSec, status:'running'|'done', result, startedAt }
  mockTimerId: null,
  mockPendingSubmit: false,
  // Export options
  exportOpts: {
    scope: 'wrongAndStar', // 'wrongAndStar' | 'due' | 'hasNote' | 'filtered' | 'officialAll'
    includeNotes: true,
    separateKey: true,
    handwriteBox: true,
    onlyCalc: false,
  },
  toastTimer: null,
};

const $ = (sel) => document.querySelector(sel);
const esc = (str) =>
  String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function showToast(msg, duration = 2600) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(app.toastTimer);
  app.toastTimer = setTimeout(() => {
    el.hidden = true;
  }, duration);
}

function persist(pushToCloud = true) {
  saveState(app.state);
  if (pushToCloud && app.cloudSync) {
    app.cloudSync.schedulePush();
  }
}

function recordTabAndPracticeResume(extra = {}) {
  const curQ = app.filtered[app.focusIdx];
  app.state.resume = {
    lastTab: app.tab,
    practiceKey: curQ ? curQ.k : (app.state.resume.practiceKey || ''),
    practiceFilters: { ...app.filters },
    sheetPage: app.sheetPage,
    updatedAt: Date.now(),
    ...extra,
  };
  persist();
}

function saveReadingPos(chapterId, sectionId = '') {
  app.state.reading = {
    ...app.state.reading,
    lastChapterId: chapterId,
    lastSectionId: sectionId,
    updatedAt: Date.now(),
  };
  persist();
}

function updateSyncUi() {
  const labelMap = {
    connected: '已同步',
    syncing: '同步中',
    offline: '離線',
  };
  const topEl = $('#syncStatusText');
  if (topEl) topEl.textContent = labelMap[app.syncStatus] || '同步';
  const modalEl = $('#syncModalStatus');
  if (modalEl) modalEl.textContent = `${app.syncDetail || labelMap[app.syncStatus] || '離線'}（房號：${app.state.settings.roomId || DEFAULT_ROOM_ID}）`;
}

function currentFilters() {
  return {
    level: app.state.settings.level,
    source: app.state.settings.source,
    dedup: app.state.settings.dedup,
    hideOutdated: app.state.settings.hideOutdated,
    subject: app.filters.subject,
    topic: app.filters.topic,
    topicCodes: app.filters.topicCodes,
    tag: app.filters.tag,
    paperId: app.filters.paperId,
    status: app.filters.status,
    search: app.filters.search,
    multiOnly: app.filters.multiOnly,
    hasAlert: app.filters.hasAlert,
  };
}

function recomputeFiltered(resetIndex = false) {
  if (!app.bank) return;
  app.filtered = filterQuestions(app.bank.questions, currentFilters(), app.state, Date.now());
  if (resetIndex) {
    app.focusIdx = 0;
    app.sheetPage = 0;
  } else {
    if (app.focusIdx >= app.filtered.length) app.focusIdx = Math.max(0, app.filtered.length - 1);
    const maxPage = Math.max(0, Math.ceil(app.filtered.length / SHEET_PAGE_SIZE) - 1);
    if (app.sheetPage > maxPage) app.sheetPage = maxPage;
  }
}

function syncUrl() {
  const params = new URLSearchParams();
  params.set('tab', app.tab);
  params.set('lv', app.state.settings.level);
  if (app.filters.subject) params.set('sj', app.filters.subject);
  if (app.filters.topic) params.set('tp', app.filters.topic.split(' ')[0]);
  const next = `${location.pathname}?${params.toString()}`;
  try {
    history.replaceState(null, '', next);
  } catch {
    // ignore in restricted contexts
  }
}

function readUrlParams() {
  const params = new URLSearchParams(location.search);
  const roomParam = params.get('room');
  if (roomParam && roomParam.trim()) {
    app.state.settings.roomId = roomParam.trim();
    saveState(app.state);
  }

  // Restore saved filters & tab first (auto-resume)
  const savedResume = app.state.resume || {};
  if (savedResume.practiceFilters && typeof savedResume.practiceFilters === 'object') {
    app.filters = { ...app.filters, ...savedResume.practiceFilters };
  }
  if (['guide', 'practice', 'mock', 'weakness', 'export'].includes(savedResume.lastTab)) {
    app.tab = savedResume.lastTab;
  }
  if (app.guide && app.state.reading && app.state.reading.lastChapterId) {
    const exists = app.guide.chapters.some((c) => c.id === app.state.reading.lastChapterId);
    if (exists) {
      app.activeChapterId = app.state.reading.lastChapterId;
      app.pendingScrollSectionId = app.state.reading.lastSectionId || '';
      if (app.state.reading.updatedAt > 0) {
        const ch = app.guide.chapters.find((c) => c.id === app.activeChapterId);
        if (ch) app.resumeBannerText = `已回到上次閱讀章節：${ch.code} ${ch.title}`;
      }
    }
  }

  // Explicit URL query params override saved resume target
  const t = params.get('tab');
  if (['guide', 'practice', 'mock', 'weakness', 'export'].includes(t)) app.tab = t;
  const lv = params.get('lv');
  if (lv === '初級' || lv === '中級') app.state.settings.level = lv;
  const sj = params.get('sj');
  if (sj === '科目一' || sj === '科目二') app.filters.subject = sj;
  const tpCode = params.get('tp');
  if (tpCode && app.bank) {
    const match = app.bank.questions.find(
      (q) => q.lv === app.state.settings.level && q.tp.startsWith(`${tpCode} `)
    );
    if (match) app.filters.topic = match.tp;
  }
}

function effectiveTheme() {
  const t = app.state.settings.theme;
  if (t === 'light' || t === 'dark') return t;
  return matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

function applyTheme() {
  const t = app.state.settings.theme;
  if (t === 'light' || t === 'dark') {
    document.documentElement.dataset.theme = t;
  } else {
    delete document.documentElement.dataset.theme;
  }
  const iconEl = $('#themeIcon');
  if (iconEl) {
    const isDark = effectiveTheme() === 'dark';
    iconEl.outerHTML = (isDark ? ICONS.sun : ICONS.moon).replace('<svg ', '<svg id="themeIcon" ');
  }
}

function updateTopbar() {
  const lv = app.state.settings.level;
  document.querySelectorAll('.level-btn').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.level === lv));
  });
  document.querySelectorAll('.nav-tab').forEach((btn) => {
    btn.setAttribute('aria-selected', String(btn.dataset.tab === app.tab));
  });
  const days = daysUntilDate(app.state.settings.examDate);
  const labelEl = $('#examLabelShort');
  const daysEl = $('#examDays');
  if (labelEl) {
    labelEl.textContent = (app.state.settings.examLabel || '目標日').replace('年第', '-').replace('梯次', '').replace('（', ' ').replace('）', '');
  }
  if (daysEl) {
    if (days === null) daysEl.textContent = '未設定';
    else if (days > 0) daysEl.textContent = `D-${days}`;
    else if (days === 0) daysEl.textContent = '今日考試';
    else daysEl.textContent = `已過 ${Math.abs(days)} 天`;
  }
}

function renderStatsForLevel(level) {
  const pool = app.bank.questions.filter((q) => q.lv === level && (!app.state.settings.dedup || q.canonical));
  let attempted = 0;
  let right = 0;
  let wrong = 0;
  let due = 0;
  let notesCount = 0;
  const now = Date.now();
  for (const q of pool) {
    const rec = app.state.records[q.k];
    if (rec && (rec.attempts || 0) > 0) {
      attempted += 1;
      right += rec.rightCount || 0;
      wrong += rec.wrongCount || 0;
      if (isDueForReview(rec, now)) due += 1;
    }
    if (getNoteText(app.state, q.k).trim()) notesCount += 1;
  }
  const pureTotal = right + wrong;
  const accuracy = pureTotal > 0 ? Math.round((right / pureTotal) * 100) : null;
  return { total: pool.length, attempted, pureTotal, accuracy, due, notesCount, wrongRecords: pool.filter((q) => (app.state.records[q.k]?.wrongCount || 0) > 0).length };
}

function formatTimer(sec) {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

/* ── Question Card Renderer (Shared Focus & Sheet) ───────── */
function renderQuestionCard(q, displayNum, opts = {}) {
  const { showPrevNext = false, totalInList = 0, listIdx = 0 } = opts;
  const draft = app.drafts[q.k] || '';
  const sub = app.submitted[q.k] || null;
  const rev = Boolean(app.revealed[q.k]);
  const showAnswer = Boolean(sub) || rev;
  const starred = isStarred(app.state, q.k);
  const rec = app.state.records[q.k];
  const noteText = getNoteText(app.state, q.k);

  const srcClass = q.src === 'official' ? 'is-official' : '';
  const topicCode = q.tp.split(' ')[0];
  const tagChips = (q.tags || [])
    .slice(0, 2)
    .map((t) => `<span class="tag-chip">${esc(TAG_LABELS[t] || t)}</span>`)
    .join('');

  const flagChips = [];
  if (q.flags && q.flags.includes('subject_fixed')) {
    flagChips.push('<span class="tag-chip is-warn">已修正分類</span>');
  }
  if (q.flags && q.flags.includes('patched_option')) {
    flagChips.push('<span class="tag-chip is-warn">已補選項 D</span>');
  }
  if (q.dupCount > 1) {
    flagChips.push(`<span class="tag-chip">重複合併 ${q.dupCount} 題</span>`);
  }

  const alertsHtml = (q.alerts || [])
    .map(
      (al) => `
      <div class="alert-band ${al.severity === 'danger' ? 'is-danger' : ''}" role="note">
        <strong>${esc(ALERT_LABELS[al.code] || al.code)}：${esc(al.title)}</strong>
        ${esc(al.detail)}
      </div>`
    )
    .join('');

  const groupHtml = q.g
    ? `<details class="q-group-box" open><summary>題組情境資料</summary>${esc(q.g)}</details>`
    : '';

  const imgHtml = (q.img || [])
    .map(
      (src) => `
      <figure class="q-figure">
        <button type="button" data-zoom-img="${esc(src)}" aria-label="點擊放大官方原題附圖">
          <img src="${esc(src)}" alt="官方公告試題附圖" loading="lazy">
        </button>
        <figcaption>官方 PDF 原題附圖（點擊放大檢視細節）</figcaption>
      </figure>`
    )
    .join('');

  const optionsHtml = q.o
    .map((optText, i) => {
      const L = LETTERS[i];
      let cls = '';
      if (showAnswer && q.a.includes(L)) cls = 'is-correct';
      else if (sub && draft.includes(L) && !q.a.includes(L)) cls = 'is-wrong';
      else if (draft.includes(L)) cls = 'is-selected';
      return `
        <button type="button" class="opt-btn ${cls}" data-action="pick" data-k="${esc(q.k)}" data-o="${L}" ${sub ? 'disabled' : ''}>
          <span class="opt-key">${L}</span>
          <span>${esc(optText)}</span>
        </button>`;
    })
    .join('');

  let statusMsg = '';
  if (sub) {
    if (sub.outcome === 'peeked') {
      statusMsg = `<span class="result-note is-peeked">已先看解答（不計入純答對率），正確答案為 ${esc(q.a)}</span>`;
    } else if (sub.correct) {
      statusMsg = `<span class="result-note is-right">答對，熟練度已提升至 Lv.${rec ? rec.mastery : 1}</span>`;
    } else {
      statusMsg = `<span class="result-note is-wrong">答錯（你選 ${esc(sub.selected)}，正解 ${esc(q.a)}），已排入立即複習</span>`;
    }
  } else if (rev) {
    statusMsg = `<span class="result-note is-peeked">已顯示答案：${esc(q.a)}（本次不計入純答對率）</span>`;
  } else if (draft) {
    statusMsg = `<span class="result-note">已選取 ${esc(draft)}，按提交作答批改</span>`;
  } else if (q.m) {
    statusMsg = '<span class="result-note">本題為複選題，請選取所有正確選項後提交</span>';
  }

  const prevHistory =
    rec && (rec.wrongCount > 0 || rec.rightCount > 0)
      ? `<span class="tag-chip ${rec.wrongCount > 0 ? 'is-danger' : ''}">歷史 對${rec.rightCount || 0} 錯${rec.wrongCount || 0}</span>`
      : '';

  const expHtml = showAnswer
    ? `
      <div class="exp-panel">
        <div class="exp-title">
          <span>${esc(q.exs || '詳解')}</span>
          <span class="mono">正確答案：${esc(q.a)}</span>
        </div>
        <div>${esc(q.ex || '暫無文字詳解。')}</div>
        ${q.src !== 'official' ? '<div style="margin-top: var(--space-xs); font-size: var(--text-xs); color: var(--color-muted);">提示：本題來自參考樣題或阿摩網友整理，答案未經官方 PDF 逐題比對。</div>' : ''}
        <div class="exp-links">
          ${q.file ? `<a href="${OFFICIAL_PDF_BASE}${encodeURIComponent(q.file)}" target="_blank" rel="noopener">開啟官方公告 PDF</a>` : ''}
          ${q.ym ? `<a href="https://yamol.tw/exam/${encodeURIComponent(q.pid)}" target="_blank" rel="noopener">前往阿摩原試卷</a>` : ''}
        </div>
      </div>`
    : '';

  const navBtns = showPrevNext
    ? `
      <button type="button" class="btn btn-sm" data-action="prevQ" ${listIdx <= 0 ? 'disabled' : ''}>上一題</button>
      <button type="button" class="btn btn-sm" data-action="nextQ" ${listIdx >= totalInList - 1 ? 'disabled' : ''}>下一題</button>`
    : '';

  return `
    <article class="q-card" data-qcard="${esc(q.k)}">
      <h3 class="q-stem"><span class="mono" style="color: var(--color-muted); margin-inline-end: var(--space-xs);">${displayNum}.</span>${esc(q.q)}</h3>
      <div class="q-meta-row">
        <span class="q-num-badge">${esc(topicCode)}</span>
        <span class="tag-chip">${esc(q.sj)}</span>
        <span class="tag-chip ${srcClass}">${esc(SOURCE_LABELS[q.src] || q.src)}</span>
        ${q.m ? '<span class="tag-chip is-multi">複選</span>' : ''}
        ${flagChips.join('')}
        ${tagChips}
        ${prevHistory}
        <span style="margin-inline-start: auto; font-size: var(--text-xs);">${esc(q.ptitle.slice(0, 34))} #${q.n}</span>
      </div>
      ${groupHtml}
      ${alertsHtml}
      ${imgHtml}
      <div class="opt-list">${optionsHtml}</div>
      <div class="q-actions">
        <div class="q-actions-left">
          ${
            sub
              ? `<button type="button" class="btn btn-sm" data-action="retryQ" data-k="${esc(q.k)}">重新練習</button>`
              : `<button type="button" class="btn btn-primary btn-sm" data-action="submitQ" data-k="${esc(q.k)}" ${draft ? '' : 'disabled'}>提交作答</button>
                 <button type="button" class="btn btn-sm" data-action="revealQ" data-k="${esc(q.k)}" ${rev ? 'disabled' : ''}>看解答</button>`
          }
          <button type="button" class="btn btn-sm ${starred ? 'btn-primary' : ''}" data-action="starQ" data-k="${esc(q.k)}" aria-pressed="${starred}">
            ${starred ? ICONS.starOn : ICONS.starOff}
            <span>${starred ? '已星號' : '星號'}</span>
          </button>
          ${statusMsg}
        </div>
        <div class="q-actions-right">${navBtns}</div>
      </div>
      ${expHtml}
      <div class="note-box">
        <label for="note-${esc(q.k)}">個人筆記（自動儲存，同步匯出至 GoodNotes PDF）</label>
        <textarea id="note-${esc(q.k)}" class="field-textarea" data-note-for="${esc(q.k)}" placeholder="寫下易混淆觀念、法規修正重點或計算步驟">${esc(noteText)}</textarea>
      </div>
    </article>`;
}

/* ── View 1: Practice Workspace ──────────────────────────── */
function renderPracticeView() {
  const lv = app.state.settings.level;
  const st = renderStatsForLevel(lv);
  const sjs = SUBJECT_NAMES[lv];

  const levelPool = app.bank.questions.filter(
    (q) => q.lv === lv && (!app.filters.subject || q.sj === app.filters.subject)
  );
  const topicOptions = [...new Set(levelPool.map((q) => q.tp))].sort((a, b) => a.localeCompare(b));
  const paperOptions = [...new Map(levelPool.map((q) => [q.pid, q.ptitle])).entries()];

  const activeAdvCount = [
    app.filters.topic,
    (app.filters.topicCodes || []).length > 0 ? 'tc' : '',
    app.filters.tag,
    app.filters.paperId,
    app.filters.status !== 'all' ? app.filters.status : '',
    app.filters.multiOnly ? '1' : '',
    app.filters.hasAlert ? '1' : '',
  ].filter(Boolean).length;

  const topicCodesChipHtml =
    (app.filters.topicCodes || []).length > 1
      ? `<button type="button" class="toggle-chip" aria-pressed="true" data-action="clearTopicCodes">章節主題篩選：${esc(app.filters.topicCodes.join(' / '))}（點此清除）</button>`
      : '';

  const isFocus = app.state.settings.viewMode === 'focus';
  let contentHtml = '';

  if (app.filtered.length === 0) {
    contentHtml = `
      <div class="state-box">
        <h3>沒有符合目前條件的題目</h3>
        <p>目前來源預設聚焦「官方公告真題」並隱藏過時/低品質題目。你可以清除篩選條件，或切換為「全部來源」檢視完整 871 題。</p>
        <div style="display: flex; gap: var(--space-xs); flex-wrap: wrap; justify-content: center;">
          <button type="button" class="btn btn-primary" data-action="clearFilters">清除篩選條件</button>
          <button type="button" class="btn" data-action="showAllSources">切換為全部來源</button>
        </div>
      </div>`;
  } else if (isFocus) {
    const q = app.filtered[app.focusIdx];
    contentHtml = renderQuestionCard(q, app.focusIdx + 1, {
      showPrevNext: true,
      totalInList: app.filtered.length,
      listIdx: app.focusIdx,
    });
  } else {
    const start = app.sheetPage * SHEET_PAGE_SIZE;
    const slice = app.filtered.slice(start, start + SHEET_PAGE_SIZE);
    const totalPages = Math.max(1, Math.ceil(app.filtered.length / SHEET_PAGE_SIZE));
    contentHtml =
      slice.map((q, idx) => renderQuestionCard(q, start + idx + 1)).join('') +
      `<div class="pager">
        <button type="button" class="btn btn-sm" data-action="sheetPrev" ${app.sheetPage === 0 ? 'disabled' : ''}>上一頁</button>
        <span class="mono" style="font-size: var(--text-sm); color: var(--color-muted);">第 ${app.sheetPage + 1} / ${totalPages} 頁</span>
        <button type="button" class="btn btn-sm" data-action="sheetNext" ${app.sheetPage >= totalPages - 1 ? 'disabled' : ''}>下一頁</button>
      </div>`;
  }

  // Right navigator grid (cap visual display at 120 buttons centered around current page/index to stay snappy)
  const navSliceStart = Math.max(0, Math.min(app.focusIdx - 24, Math.max(0, app.filtered.length - 100)));
  const navSlice = app.filtered.slice(navSliceStart, navSliceStart + 100);
  const gridHtml = navSlice
    .map((q, offset) => {
      const idx = navSliceStart + offset;
      const rec = app.state.records[q.k];
      const sub = app.submitted[q.k];
      let cls = '';
      if (isFocus && idx === app.focusIdx) cls += ' is-current';
      if ((sub && sub.outcome === 'correct') || (!sub && rec && rec.lastOutcome === 'correct')) cls += ' is-right';
      else if ((sub && sub.outcome === 'wrong') || (!sub && rec && rec.lastOutcome === 'wrong')) cls += ' is-wrong';
      else if ((sub && sub.outcome === 'peeked') || (!sub && rec && rec.lastOutcome === 'peeked')) cls += ' is-peeked';
      if (isStarred(app.state, q.k)) cls += ' is-flagged';
      return `<button type="button" class="q-dot${cls}" data-action="jumpQ" data-idx="${idx}" aria-label="前往第 ${idx + 1} 題">${idx + 1}</button>`;
    })
    .join('');

  return `
    <div class="view-head">
      <h1>${esc(lv)}專注刷題工作區</h1>
      <div class="view-meta">
        <span class="meta-stat">目前篩選 <strong>${app.filtered.length}</strong> 題</span>
        <span class="meta-stat">已練 <strong>${st.attempted}</strong> / <strong>${st.total}</strong></span>
        <span class="meta-stat">純答對率 <strong>${st.accuracy === null ? '—' : `${st.accuracy}%`}</strong></span>
        <span class="meta-stat">待複習 <strong>${st.due}</strong></span>
      </div>
    </div>

    <div class="filter-bar">
      <div class="subject-pills" role="group" aria-label="科目切換">
        <button type="button" class="subject-pill" data-sj="" aria-pressed="${app.filters.subject === ''}">全部科目</button>
        <button type="button" class="subject-pill" data-sj="科目一" aria-pressed="${app.filters.subject === '科目一'}">科目一</button>
        <button type="button" class="subject-pill" data-sj="科目二" aria-pressed="${app.filters.subject === '科目二'}">科目二</button>
      </div>

      <select id="selSource" class="field-select" aria-label="題庫來源">
        <option value="official" ${app.state.settings.source === 'official' ? 'selected' : ''}>官方 115 真題</option>
        <option value="all" ${app.state.settings.source === 'all' ? 'selected' : ''}>全部來源（含樣題/網友）</option>
        <option value="sample" ${app.state.settings.source === 'sample' ? 'selected' : ''}>僅官方參考樣題</option>
        <option value="other" ${app.state.settings.source === 'other' ? 'selected' : ''}>僅網友整理題</option>
      </select>

      <input type="search" id="inpSearch" class="field-input search-input" value="${esc(app.filters.search)}" placeholder="搜尋關鍵字，例如 CBAM、ISO 14068、碳費">

      <button type="button" class="toggle-chip" data-toggle="dedup" aria-pressed="${app.state.settings.dedup}">去重</button>
      <button type="button" class="toggle-chip" data-toggle="hideOutdated" aria-pressed="${app.state.settings.hideOutdated}">隔離過時/劣質</button>
      <button type="button" class="toggle-chip" data-toggle="viewMode" aria-pressed="${isFocus}">${isFocus ? '單題專注' : '整卷清單'}</button>
      ${topicCodesChipHtml}
    </div>

    <details class="adv-filters" ${activeAdvCount > 0 ? 'open' : ''}>
      <summary>
        <span>進階篩選（評鑑主題 / 知識維度 / 狀態 / 試卷）${activeAdvCount > 0 ? ` — 已套用 ${activeAdvCount} 項` : ''}</span>
      </summary>
      <div class="adv-grid">
        <div class="field-group">
          <label for="selTopic">評鑑主題</label>
          <select id="selTopic" class="field-select">
            <option value="">全部主題</option>
            ${topicOptions.map((tp) => `<option value="${esc(tp)}" ${app.filters.topic === tp ? 'selected' : ''}>${esc(tp.slice(0, 38))}</option>`).join('')}
          </select>
        </div>
        <div class="field-group">
          <label for="selTag">知識維度標籤</label>
          <select id="selTag" class="field-select">
            <option value="">全部維度</option>
            ${Object.entries(TAG_LABELS).map(([k, lbl]) => `<option value="${k}" ${app.filters.tag === k ? 'selected' : ''}>${esc(lbl)}</option>`).join('')}
          </select>
        </div>
        <div class="field-group">
          <label for="selStatus">複習狀態</label>
          <select id="selStatus" class="field-select">
            <option value="all" ${app.filters.status === 'all' ? 'selected' : ''}>全部狀態</option>
            <option value="unseen" ${app.filters.status === 'unseen' ? 'selected' : ''}>尚未作答</option>
            <option value="due" ${app.filters.status === 'due' ? 'selected' : ''}>今日到期複習</option>
            <option value="wrong" ${app.filters.status === 'wrong' ? 'selected' : ''}>曾經答錯</option>
            <option value="starred" ${app.filters.status === 'starred' ? 'selected' : ''}>已標記星號</option>
            <option value="hasNote" ${app.filters.status === 'hasNote' ? 'selected' : ''}>有個人筆記</option>
            <option value="mastered" ${app.filters.status === 'mastered' ? 'selected' : ''}>已精熟 (Lv.3)</option>
          </select>
        </div>
        <div class="field-group">
          <label for="selPaper">指定試卷</label>
          <select id="selPaper" class="field-select">
            <option value="">全部試卷</option>
            ${paperOptions.map(([id, title]) => `<option value="${esc(id)}" ${app.filters.paperId === id ? 'selected' : ''}>${esc(title.slice(0, 34))}</option>`).join('')}
          </select>
        </div>
      </div>
      <div style="display: flex; flex-wrap: wrap; gap: var(--space-xs); padding-bottom: var(--space-sm);">
        <button type="button" class="toggle-chip" data-toggle="multiOnly" aria-pressed="${app.filters.multiOnly}">只看複選題</button>
        <button type="button" class="toggle-chip" data-toggle="hasAlert" aria-pressed="${app.filters.hasAlert}">只看含警示或疑義題</button>
        <button type="button" class="btn btn-sm" data-action="clearFilters">重設全部篩選</button>
      </div>
    </details>

    <div class="practice-layout">
      <div class="practice-main">${contentHtml}</div>
      <aside class="practice-rail" aria-label="題號導覽與進度">
        <h2 class="rail-section-head">${esc(lv)}導覽列</h2>
        <div style="font-size: var(--text-xs); color: var(--color-muted);">${esc(app.filters.subject ? `${app.filters.subject} ${sjs[app.filters.subject]}` : '涵蓋兩科全部內容')}</div>
        <div class="kpi-pair">
          <div class="kpi-cell">
            <span class="kpi-value">${st.accuracy === null ? '—' : `${st.accuracy}%`}</span>
            <span class="kpi-label">純答對率（不含偷看）</span>
          </div>
          <div class="kpi-cell">
            <span class="kpi-value">${st.due}</span>
            <span class="kpi-label">今日到期複習</span>
          </div>
        </div>
        <div class="q-grid">${gridHtml}</div>
        <div class="shortcut-hint">
          快捷鍵：<span class="kbd">1</span> 至 <span class="kbd">4</span> 選答，<span class="kbd">Enter</span> 提交或下題，<span class="kbd">S</span> 星號，<span class="kbd">R</span> 看解答，<span class="kbd">?</span> 完整說明。
        </div>
      </aside>
    </div>`;
}

/* ── View 2: Full Mock Exam ──────────────────────────────── */
function saveMockSession() {
  try {
    if (app.mock && app.mock.status === 'running') {
      sessionStorage.setItem(MOCK_SESSION_KEY, JSON.stringify(app.mock));
    } else {
      sessionStorage.removeItem(MOCK_SESSION_KEY);
    }
  } catch {
    // ignore storage quota errors
  }
}

function stopMockTimer() {
  if (app.mockTimerId) {
    clearInterval(app.mockTimerId);
    app.mockTimerId = null;
  }
}

function startMockTimer() {
  stopMockTimer();
  app.mockTimerId = setInterval(() => {
    if (!app.mock || app.mock.status !== 'running') {
      stopMockTimer();
      return;
    }
    app.mock.remainingSec -= 1;
    const tEl = $('#mockTimerVal');
    if (tEl) {
      tEl.textContent = formatTimer(app.mock.remainingSec);
      tEl.classList.toggle('is-low', app.mock.remainingSec <= 300);
    }
    if (app.mock.remainingSec % 5 === 0) saveMockSession();
    if (app.mock.remainingSec <= 0) {
      finishMockExam(true);
    }
  }, 1000);
}

function beginMockExam(mode) {
  const lv = app.state.settings.level;
  const src = app.state.settings.source === 'official' ? 'official' : 'all';
  const subjects = mode === 'both' ? ['科目一', '科目二'] : [mode];
  const sections = subjects.map((sj) => ({
    subject: sj,
    questions: buildMockPaper(app.bank.questions, { level: lv, subject: sj, source: src, count: 50 }),
  }));
  app.mock = {
    id: `mock-${Date.now()}`,
    level: lv,
    mode: mode === 'both' ? 'both' : 'single',
    sections: sections.map((s) => ({ subject: s.subject, keys: s.questions.map((q) => q.k) })),
    currentSection: 0,
    currentIdx: 0,
    answers: {},
    flags: {},
    remainingSec: 75 * 60,
    status: 'running',
    startedAt: Date.now(),
    result: null,
  };
  app.mockPendingSubmit = false;
  saveMockSession();
  startMockTimer();
  render();
}

function finishMockExam(autoSubmit = false) {
  if (!app.mock || app.mock.status !== 'running') return;
  stopMockTimer();
  const now = Date.now();
  const subjectResults = [];
  const topicBreakdown = new Map();

  for (const sec of app.mock.sections) {
    let correct = 0;
    const qs = sec.keys.map((k) => app.byKey.get(k)).filter(Boolean);
    for (const q of qs) {
      const picked = app.mock.answers[q.k] || '';
      const res = gradeQuestion(q, picked, false);
      if (res.correct) correct += 1;

      const updated = updateMastery(app.state.records[q.k], res.outcome, now);
      updated.lastAnswer = picked;
      applyRecordWithDedup(app.state, q, updated);

      if (!topicBreakdown.has(q.tp)) {
        topicBreakdown.set(q.tp, { tp: q.tp, sj: q.sj, total: 0, correct: 0 });
      }
      const tb = topicBreakdown.get(q.tp);
      tb.total += 1;
      if (res.correct) tb.correct += 1;
    }
    subjectResults.push({ subject: sec.subject, correct, total: qs.length });
  }

  persist();
  const evalRes = evaluateMockExam(app.mock.level, app.mock.mode, subjectResults);
  const record = {
    id: app.mock.id,
    level: app.mock.level,
    mode: app.mock.mode,
    finishedAt: now,
    passed: evalRes.passed,
    average: evalRes.average,
    subjects: evalRes.subjects,
    ruleText: evalRes.ruleText,
    topicStats: [...topicBreakdown.values()].sort((a, b) => a.correct / a.total - b.correct / b.total),
    autoSubmit,
  };
  app.mock.status = 'done';
  app.mock.result = record;
  app.state.mockHistory.unshift(record);
  app.state.mockHistory = app.state.mockHistory.slice(0, 60);
  persist();
  saveMockSession();
  render();
  showToast(autoSubmit ? '作答時間到，已自動交卷計分' : '已交卷並更新錯題本熟練度');
}

function renderMockView() {
  const lv = app.state.settings.level;
  const sjs = SUBJECT_NAMES[lv];

  if (!app.mock) {
    const historyRows = (app.state.mockHistory || []).slice(0, 10).map((h) => `
      <tr>
        <td class="mono">${new Date(h.finishedAt).toLocaleDateString('zh-TW')}</td>
        <td>${esc(h.level)}</td>
        <td>${esc(h.subjects.map((s) => `${s.subject} ${s.score}分`).join(' / '))}</td>
        <td class="num">${h.average}</td>
        <td><span class="tag-chip ${h.passed ? 'is-official' : 'is-danger'}">${h.passed ? '及格' : '未達標'}</span></td>
      </tr>`).join('');

    return `
      <div class="view-head">
        <h1>${esc(lv)}全真限時模擬考</h1>
        <div class="view-meta">
          <span class="meta-stat">比照官方電腦測驗計時 <strong>75:00</strong></span>
          <span class="meta-stat">交卷自動同步錯題本</span>
        </div>
      </div>

      <div class="mock-setup-grid">
        <section class="mock-option">
          <h3>雙科全真模擬（推薦）</h3>
          <p>${lv === '初級' ? '科目一與科目二各 50 題。官方及格標準：兩科總平均 ≥ 70 分，且單科均不得低於 60 分。' : '科目一與科目二各 50 題（含複選題與題組）。官方及格標準：兩科皆須分別達 70 分以上。'}</p>
          <button type="button" class="btn btn-primary" data-action="startMock" data-mode="both">開始雙科模擬考</button>
        </section>
        <section class="mock-option">
          <h3>科目一單科模擬</h3>
          <p>${esc(sjs['科目一'])}，隨機抽取 50 題去重試題。單科達 70 分以上視為及格。</p>
          <button type="button" class="btn" data-action="startMock" data-mode="科目一">開始科目一</button>
        </section>
        <section class="mock-option">
          <h3>科目二單科模擬</h3>
          <p>${esc(sjs['科目二'])}，隨機抽取 50 題去重試題。單科達 70 分以上視為及格。</p>
          <button type="button" class="btn" data-action="startMock" data-mode="科目二">開始科目二</button>
        </section>
      </div>

      <h2 class="section-heading">歷次模擬考成績紀錄</h2>
      ${
        historyRows
          ? `<div class="table-scroll"><table class="data-table"><thead><tr><th>日期</th><th>級別</th><th>各科得分</th><th class="num">平均</th><th>判定</th></tr></thead><tbody>${historyRows}</tbody></table></div>`
          : `<div class="state-box"><h3>尚無模擬考紀錄</h3><p>完成任一場模擬考後，系統會自動依 iPAS 及格線判定並記錄失分主題。</p></div>`
      }`;
  }

  if (app.mock.status === 'done') {
    const r = app.mock.result;
    const topicRows = r.topicStats
      .map((t) => {
        const pct = Math.round((t.correct / t.total) * 100);
        const cls = pct < 60 ? 'is-weak' : pct < 80 ? 'is-mid' : '';
        return `
          <tr>
            <td>${esc(t.tp)}</td>
            <td>${esc(t.sj)}</td>
            <td class="num">${t.correct} / ${t.total}</td>
            <td class="num">${pct}%</td>
            <td style="min-width: 110px;"><div class="meter"><div class="meter-fill ${cls}" style="transform: scaleX(${pct / 100});"></div></div></td>
          </tr>`;
      })
      .join('');

    return `
      <div class="view-head">
        <h1>${esc(r.level)}模擬考成績單</h1>
        <div class="view-meta">
          <button type="button" class="btn btn-sm" data-action="exitMock">返回模擬考大廳</button>
          <button type="button" class="btn btn-primary btn-sm" data-action="gotoWrongQueue">前往複習錯題本</button>
        </div>
      </div>

      <div class="verdict-banner ${r.passed ? '' : 'is-fail'}">
        <h3>${r.passed ? '通過及格標準' : '尚未達及格標準'} — 平均 ${r.average} 分</h3>
        <p>${esc(r.ruleText)}</p>
        <div style="display: flex; flex-wrap: wrap; gap: var(--space-md); margin-top: var(--space-sm); font-family: var(--font-mono); font-size: var(--text-md);">
          ${r.subjects.map((s) => `<span>${esc(s.subject)}：${s.score} 分（${s.correct} / ${s.total}）</span>`).join('')}
        </div>
      </div>

      <h2 class="section-heading">評鑑主題失分檢視（由弱至強）</h2>
      <div class="table-scroll">
        <table class="data-table">
          <thead><tr><th>評鑑主題</th><th>科目</th><th class="num">答對</th><th class="num">正確率</th><th>掌握條</th></tr></thead>
          <tbody>${topicRows}</tbody>
        </table>
      </div>`;
  }

  // Running mock exam UI (answers strictly hidden until submit!)
  const sec = app.mock.sections[app.mock.currentSection];
  const qs = sec.keys.map((k) => app.byKey.get(k)).filter(Boolean);
  const q = qs[app.mock.currentIdx];
  const answeredTotal = app.mock.sections.reduce(
    (sum, s) => sum + s.keys.filter((k) => Boolean(app.mock.answers[k])).length,
    0
  );
  const totalQ = app.mock.sections.reduce((sum, s) => sum + s.keys.length, 0);
  const picked = app.mock.answers[q.k] || '';
  const flagged = Boolean(app.mock.flags[q.k]);

  const secTabs =
    app.mock.sections.length > 1
      ? `<div class="subject-pills" role="group" aria-label="模擬考科目">
          ${app.mock.sections
            .map(
              (s, i) =>
                `<button type="button" class="subject-pill" data-action="mockSection" data-idx="${i}" aria-pressed="${i === app.mock.currentSection}">${esc(s.subject)}</button>`
            )
            .join('')}
        </div>`
      : `<span class="tag-chip is-official">${esc(sec.subject)}</span>`;

  const gridHtml = qs
    .map((item, i) => {
      let cls = '';
      if (i === app.mock.currentIdx) cls += ' is-current';
      if (app.mock.answers[item.k]) cls += ' is-right';
      if (app.mock.flags[item.k]) cls += ' is-flagged';
      return `<button type="button" class="q-dot${cls}" data-action="mockJump" data-idx="${i}">${i + 1}</button>`;
    })
    .join('');

  return `
    <div class="mock-bar">
      <div style="display: flex; align-items: center; gap: var(--space-sm); flex-wrap: wrap;">
        ${secTabs}
        <span class="mono" style="font-size: var(--text-sm); color: var(--color-muted);">已答 ${answeredTotal} / ${totalQ}</span>
      </div>
      <div style="display: flex; align-items: center; gap: var(--space-sm); flex-wrap: wrap;">
        <span class="mock-timer ${app.mock.remainingSec <= 300 ? 'is-low' : ''}" id="mockTimerVal">${formatTimer(app.mock.remainingSec)}</span>
        ${
          app.mockPendingSubmit
            ? `<span style="font-size: var(--text-xs); color: var(--color-error); font-weight: 600;">尚有 ${totalQ - answeredTotal} 題未答，確定交卷？</span>
               <button type="button" class="btn btn-danger btn-sm" data-action="mockConfirmSubmit">確定交卷</button>
               <button type="button" class="btn btn-sm" data-action="mockCancelSubmit">繼續作答</button>`
            : `<button type="button" class="btn btn-primary btn-sm" data-action="mockSubmit">交卷計分</button>
               <button type="button" class="btn btn-sm" data-action="exitMock">放棄本場</button>`
        }
      </div>
    </div>

    <div class="practice-layout">
      <div class="practice-main">
        <article class="q-card">
          <h3 class="q-stem"><span class="mono" style="color: var(--color-muted); margin-inline-end: var(--space-xs);">${app.mock.currentIdx + 1}.</span>${esc(q.q)}</h3>
          <div class="q-meta-row">
            <span class="q-num-badge">${esc(q.sj)}</span>
            ${q.m ? '<span class="tag-chip is-multi">複選題</span>' : '<span class="tag-chip">單選題</span>'}
            ${flagged ? '<span class="tag-chip is-warn">已標記待查</span>' : ''}
          </div>
          ${q.g ? `<details class="q-group-box" open><summary>題組情境資料</summary>${esc(q.g)}</details>` : ''}
          ${(q.img || []).map((s) => `<figure class="q-figure"><button type="button" data-zoom-img="${esc(s)}"><img src="${esc(s)}" alt="試題附圖"></button></figure>`).join('')}
          <div class="opt-list">
            ${q.o
              .map((optText, i) => {
                const L = LETTERS[i];
                return `<button type="button" class="opt-btn ${picked.includes(L) ? 'is-selected' : ''}" data-action="mockPick" data-k="${esc(q.k)}" data-o="${L}"><span class="opt-key">${L}</span><span>${esc(optText)}</span></button>`;
              })
              .join('')}
          </div>
          <div class="q-actions">
            <div class="q-actions-left">
              <button type="button" class="btn btn-sm ${flagged ? 'btn-primary' : ''}" data-action="mockFlag" data-k="${esc(q.k)}">${flagged ? '取消待查標記' : '標記待查'}</button>
            </div>
            <div class="q-actions-right">
              <button type="button" class="btn btn-sm" data-action="mockPrev" ${app.mock.currentIdx === 0 ? 'disabled' : ''}>上一題</button>
              <button type="button" class="btn btn-sm" data-action="mockNext" ${app.mock.currentIdx >= qs.length - 1 ? 'disabled' : ''}>下一題</button>
            </div>
          </div>
        </article>
      </div>
      <aside class="practice-rail" aria-label="模擬考題卡">
        <h2 class="rail-section-head">答題卡（${esc(sec.subject)}）</h2>
        <div class="q-grid">${gridHtml}</div>
        <div class="shortcut-hint">黃色底線代表「標記待查」，綠色底代表已選答。交卷前不會顯示對錯。</div>
      </aside>
    </div>`;
}

/* ── View 3: Weakness Diagnostics & Leitner Error Book ───── */
function renderWeaknessView() {
  const lv = app.state.settings.level;
  const pool = app.bank.questions.filter(
    (q) => q.lv === lv && (!app.state.settings.dedup || q.canonical) && (!app.state.settings.hideOutdated || !(q.alerts || []).some((a) => a.code === 'deprecated_standard' || a.code === 'low_quality_community'))
  );
  const st = renderStatsForLevel(lv);
  const diag = computeTopicDiagnostics(pool, app.state, Date.now());

  const topicRows = diag
    .map((row) => {
      const barPct = row.accuracy === null ? 0 : row.accuracy;
      const barCls = row.accuracy === null ? '' : row.accuracy < 60 ? 'is-weak' : row.accuracy < 80 ? 'is-mid' : '';
      return `
        <tr>
          <td><span class="mono" style="font-weight: 700; margin-inline-end: var(--space-xs);">${esc(row.code)}</span>${esc(row.name.slice(0, 34))}</td>
          <td>${esc(row.sj)}</td>
          <td class="num">${row.attempted} / ${row.total}</td>
          <td class="num">${row.accuracy === null ? '—' : `${row.accuracy}%`}</td>
          <td class="num">${row.dueCount}</td>
          <td style="min-width: 96px;"><div class="meter"><div class="meter-fill ${barCls}" style="transform: scaleX(${barPct / 100});"></div></div></td>
          <td><button type="button" class="btn btn-sm" data-action="drillTopic" data-tp="${esc(row.tp)}">專攻</button></td>
        </tr>`;
    })
    .join('');

  const now = Date.now();
  const queues = {
    due: pool.filter((q) => isDueForReview(app.state.records[q.k], now)),
    wrong: pool.filter((q) => (app.state.records[q.k]?.wrongCount || 0) > 0),
    calc: pool.filter((q) => (q.tags || []).includes('calculation')),
    starred: pool.filter((q) => isStarred(app.state, q.k)),
    notes: pool.filter((q) => getNoteText(app.state, q.k).trim()),
  };
  const qList = queues[app.queueTab] || [];

  const queueHtml =
    qList.length > 0
      ? `<div class="table-scroll"><table class="data-table">
          <thead><tr><th>題號</th><th>主題</th><th>題幹摘要</th><th class="num">熟練度</th><th class="num">錯次</th><th>操作</th></tr></thead>
          <tbody>${qList.slice(0, 40).map((q) => {
            const rec = app.state.records[q.k] || {};
            return `<tr>
              <td class="mono">${esc(q.k)}</td>
              <td class="mono">${esc(q.tp.split(' ')[0])}</td>
              <td>${esc(q.q.slice(0, 48))}</td>
              <td class="num">Lv.${rec.mastery || 0}</td>
              <td class="num">${rec.wrongCount || 0}</td>
              <td><button type="button" class="btn btn-sm" data-action="openQueueItem" data-k="${esc(q.k)}">練習</button></td>
            </tr>`;
          }).join('')}</tbody>
        </table></div>`
      : `<div class="state-box"><h3>此複習佇列目前清空</h3><p>做得好！或切換至上方其他佇列（例如「計算與數據」專攻）繼續練習。</p></div>`;

  return `
    <div class="view-head">
      <h1>${esc(lv)}弱點診斷與間隔重複錯題本</h1>
      <div class="view-meta">
        <span class="meta-stat">Leitner 4 階間隔：<strong>0 / 1 / 3 / 7 天</strong></span>
      </div>
    </div>

    <div class="kpi-strip">
      <div class="kpi-stat"><span class="kpi-stat-value">${st.attempted}</span><span class="kpi-label">已練習題數（共 ${st.total} 題）</span></div>
      <div class="kpi-stat"><span class="kpi-stat-value">${st.accuracy === null ? '—' : `${st.accuracy}%`}</span><span class="kpi-label">真實純答對率（排除偷看）</span></div>
      <div class="kpi-stat"><span class="kpi-stat-value">${st.due}</span><span class="kpi-label">今日到期需複習</span></div>
      <div class="kpi-stat"><span class="kpi-stat-value">${st.wrongRecords}</span><span class="kpi-label">歷史曾經答錯題數</span></div>
      <div class="kpi-stat"><span class="kpi-stat-value">${st.notesCount}</span><span class="kpi-label">已撰寫個人筆記</span></div>
    </div>

    <h2 class="section-heading">評鑑主題掌握度排行（優先強化弱點）</h2>
    <div class="table-scroll">
      <table class="data-table">
        <thead><tr><th>評鑑主題</th><th>科目</th><th class="num">覆蓋</th><th class="num">純正確率</th><th class="num">到期</th><th>掌握條</th><th>行動</th></tr></thead>
        <tbody>${topicRows}</tbody>
      </table>
    </div>

    <h2 class="section-heading">智慧複習佇列</h2>
    <div class="queue-tabs" role="tablist" aria-label="複習佇列">
      <button type="button" class="toggle-chip" data-queue="due" aria-pressed="${app.queueTab === 'due'}">今日到期 (${queues.due.length})</button>
      <button type="button" class="toggle-chip" data-queue="wrong" aria-pressed="${app.queueTab === 'wrong'}">曾答錯 (${queues.wrong.length})</button>
      <button type="button" class="toggle-chip" data-queue="calc" aria-pressed="${app.queueTab === 'calc'}">計算與數據專攻 (${queues.calc.length})</button>
      <button type="button" class="toggle-chip" data-queue="starred" aria-pressed="${app.queueTab === 'starred'}">已星號 (${queues.starred.length})</button>
      <button type="button" class="toggle-chip" data-queue="notes" aria-pressed="${app.queueTab === 'notes'}">有筆記 (${queues.notes.length})</button>
    </div>
    ${queueHtml}`;
}

/* ── View 4: GoodNotes PDF Export & Audit Report ─────────── */
function getExportSelection() {
  const lv = app.state.settings.level;
  const now = Date.now();
  const base = app.bank.questions.filter((q) => q.lv === lv && (!app.state.settings.dedup || q.canonical));
  let list = [];
  if (app.exportOpts.scope === 'wrongAndStar') {
    list = base.filter((q) => (app.state.records[q.k]?.wrongCount || 0) > 0 || isStarred(app.state, q.k));
  } else if (app.exportOpts.scope === 'due') {
    list = base.filter((q) => isDueForReview(app.state.records[q.k], now));
  } else if (app.exportOpts.scope === 'hasNote') {
    list = base.filter((q) => getNoteText(app.state, q.k).trim());
  } else if (app.exportOpts.scope === 'filtered') {
    list = app.filtered.slice();
  } else {
    list = base.filter((q) => q.src === 'official');
  }
  if (app.exportOpts.onlyCalc) {
    list = list.filter((q) => (q.tags || []).includes('calculation'));
  }
  return list;
}

function buildPrintSheetHtml(items) {
  const lv = app.state.settings.level;
  const grouped = new Map();
  for (const q of items) {
    if (!grouped.has(q.tp)) grouped.set(q.tp, []);
    grouped.get(q.tp).push(q);
  }
  const topicsSorted = [...grouped.keys()].sort((a, b) => a.localeCompare(b));
  const todayStr = new Date().toLocaleDateString('zh-TW');
  const scopeLabel = {
    wrongAndStar: '錯題與星號標記',
    due: '今日到期複習題',
    hasNote: '含個人筆記題',
    filtered: '目前篩選清單',
    officialAll: '115 官方公告真題全集',
  }[app.exportOpts.scope];

  let seq = 0;
  const bodyHtml = topicsSorted
    .map((tp) => {
      const qs = grouped.get(tp);
      return `
        <h2 class="print-topic-head">${esc(tp)}（${qs.length} 題）</h2>
        ${qs
          .map((q) => {
            seq += 1;
            const rec = app.state.records[q.k];
            const note = getNoteText(app.state, q.k).trim();
            const badges = [];
            if (rec && rec.wrongCount > 0) badges.push(`<span class="print-badge is-err">曾錯 ${rec.wrongCount} 次</span>`);
            if (isStarred(app.state, q.k)) badges.push('<span class="print-badge is-warn">星號重點</span>');
            if ((q.tags || []).includes('calculation')) badges.push('<span class="print-badge">計算題</span>');
            if (q.alerts && q.alerts.length) badges.push('<span class="print-badge is-warn">含勘誤或疑義註記</span>');
            if (q.m) badges.push('<span class="print-badge">複選</span>');

            const ansInline = !app.exportOpts.separateKey
              ? `<div class="print-ans"><strong>答案：${esc(q.a)}</strong>${q.ex ? ` — ${esc(q.ex)}` : ''}</div>`
              : '';
            const savedNote = app.exportOpts.includeNotes && note
              ? `<div class="print-note-saved">個人筆記：${esc(note)}</div>`
              : '';
            const handwrite = app.exportOpts.handwriteBox
              ? '<div class="print-handwrite">Apple Pencil 筆記與驗算區</div>'
              : '';

            return `
              <article class="print-q">
                <div class="print-q-stem">${seq}. ${esc(q.q)}</div>
                <div class="print-q-meta">
                  <span>${esc(q.sj)}</span>
                  <span>${esc(SOURCE_LABELS[q.src])}</span>
                  <span>#${q.n}</span>
                  ${badges.join('')}
                </div>
                ${q.g ? `<div style="font-size: 8.5pt; color: var(--color-ink-2); margin-bottom: 1.5mm; white-space: pre-wrap;">${esc(q.g)}</div>` : ''}
                ${(q.img || []).map((src) => `<img class="print-img" src="${esc(src)}" alt="官方原題附圖">`).join('')}
                <div class="print-opts">${q.o.map((o, i) => `<div>(${LETTERS[i]}) ${esc(o)}</div>`).join('')}</div>
                ${ansInline}
                ${savedNote}
                ${handwrite}
              </article>`;
          })
          .join('')}`;
    })
    .join('');

  const appendixHtml = app.exportOpts.separateKey
    ? `
      <section class="print-appendix">
        <h2 class="print-topic-head">解答與詳解附錄（考前自測分離版）</h2>
        ${items
          .map((q, idx) => {
            const alertLine = (q.alerts || []).map((a) => `【${a.title}】${a.detail}`).join(' ');
            return `<div class="print-appendix-row"><strong>${idx + 1}. 答案 ${esc(q.a)}</strong>（${esc(q.tp.split(' ')[0])} / ${esc(q.k)}）\n${esc(q.ex || '')}${alertLine ? `\n${esc(alertLine)}` : ''}</div>`;
          })
          .join('')}
      </section>`
    : '';

  return `
    <div class="print-cover">
      <h1>iPAS 淨零碳規劃管理師（${esc(lv)}）個人精裝講義</h1>
      <p>產出日期：${todayStr}　目標梯次：${esc(app.state.settings.examLabel)}（${esc(app.state.settings.examDate)}）</p>
      <table class="print-meta-table">
        <tr><th>匯出範圍</th><td>${esc(scopeLabel)}${app.exportOpts.onlyCalc ? '（僅計算與數據題）' : ''}</td><th>總題數</th><td>${items.length} 題</td></tr>
        <tr><th>排版模式</th><td>${app.exportOpts.separateKey ? '題目與解答分離（附錄）' : '題後附答案詳解'}</td><th>手寫留白</th><td>${app.exportOpts.handwriteBox ? '含 Apple Pencil 筆記格' : '緊湊省紙版'}</td></tr>
      </table>
    </div>
    ${bodyHtml}
    ${appendixHtml}`;
}

async function triggerGoodNotesPrint() {
  const items = getExportSelection();
  if (items.length === 0) {
    showToast('目前匯出範圍沒有題目，請改選「115 官方公告真題全集」或「目前篩選清單」');
    return;
  }
  const sheet = $('#printSheet');
  sheet.innerHTML = buildPrintSheetHtml(items);
  sheet.setAttribute('aria-hidden', 'false');
  const imgs = [...sheet.querySelectorAll('img')];
  if (imgs.length > 0) {
    await Promise.all(
      imgs.map((img) =>
        img.complete && img.naturalWidth > 0
          ? Promise.resolve()
          : (img.decode ? img.decode() : Promise.resolve()).catch(() => {})
      )
    );
  }
  window.print();
  sheet.setAttribute('aria-hidden', 'true');
}

function downloadMarkdownExport() {
  const items = getExportSelection();
  if (items.length === 0) {
    showToast('目前匯出範圍沒有題目');
    return;
  }
  const lines = [
    `# iPAS 淨零碳規劃管理師（${app.state.settings.level}）複習筆記`,
    '',
    `> 匯出日期：${new Date().toLocaleDateString('zh-TW')}｜共 ${items.length} 題`,
    '',
  ];
  items.forEach((q, idx) => {
    lines.push(`## ${idx + 1}. ${q.q}`);
    lines.push(`- 來源：${SOURCE_LABELS[q.src]}｜${q.tp}｜題號 \`${q.k}\``);
    q.o.forEach((o, i) => lines.push(`- (${LETTERS[i]}) ${o}`));
    lines.push(`- **正確答案：${q.a}**`);
    if (q.ex) lines.push(`- 詳解：${q.ex}`);
    const note = getNoteText(app.state, q.k).trim();
    if (app.exportOpts.includeNotes && note) lines.push(`- **個人筆記**：${note}`);
    lines.push('');
  });
  const blob = new Blob([lines.join('\n')], { type: 'text/markdown;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `iPAS_淨零碳_${app.state.settings.level}_筆記_${new Date().toISOString().slice(0, 10)}.md`;
  a.click();
  URL.revokeObjectURL(a.href);
  showToast('已下載 Markdown 筆記檔');
}

function renderExportView() {
  const selected = getExportSelection();
  const s = app.audit.summary;
  const subRows = (app.audit.subjectFixes || [])
    .map(
      (f) => `<tr><td class="mono">${esc(f.k)}</td><td>${esc(f.before)}</td><td>${esc(f.after)}</td><td>${esc(f.q)}</td></tr>`
    )
    .join('');
  const alertRows = (app.audit.alerts || [])
    .map(
      (a) => `<tr><td class="mono">${esc(a.k)}</td><td><span class="tag-chip ${a.code === 'disputed_official' || a.code === 'low_quality_community' ? 'is-danger' : 'is-warn'}">${esc(ALERT_LABELS[a.code] || a.code)}</span></td><td>${esc(a.title)}</td><td>${esc(a.q)}</td></tr>`
    )
    .join('');
  const patchRows = (app.audit.optionPatches || [])
    .map(
      (p) => `<tr><td class="mono">${esc(p.k)}</td><td>補選項 D：${esc(p.added)}</td><td>${esc(p.reason)}</td></tr>`
    )
    .join('');

  return `
    <div class="view-head">
      <h1>iPad GoodNotes 精裝 PDF 匯出與題庫勘誤報告</h1>
      <div class="view-meta">
        <span class="meta-stat">來源總題數 <strong>${app.bank.meta.totalQuestions}</strong></span>
        <span class="meta-stat">去重唯一題 <strong>${app.bank.meta.canonicalQuestions}</strong></span>
      </div>
    </div>

    <section class="export-panel">
      <div>
        <h3>自訂 GoodNotes 列印講義</h3>
        <p style="font-size: var(--text-sm); color: var(--color-ink-2);">專為 iPad Apple Pencil 優化之 A4 直式向量排版：自動強制純白紙底、杜絕跨頁斷題，在瀏覽器列印視窗選擇「儲存為 PDF」即可直接匯入 GoodNotes。</p>
        <div class="field-group" style="margin-top: var(--space-sm); max-width: 360px;">
          <label for="selExportScope">匯出題目範圍（${esc(app.state.settings.level)}）</label>
          <select id="selExportScope" class="field-select">
            <option value="wrongAndStar" ${app.exportOpts.scope === 'wrongAndStar' ? 'selected' : ''}>錯題與星號標記</option>
            <option value="due" ${app.exportOpts.scope === 'due' ? 'selected' : ''}>今日到期複習題</option>
            <option value="hasNote" ${app.exportOpts.scope === 'hasNote' ? 'selected' : ''}>含個人筆記題</option>
            <option value="filtered" ${app.exportOpts.scope === 'filtered' ? 'selected' : ''}>專注刷題目前篩選清單</option>
            <option value="officialAll" ${app.exportOpts.scope === 'officialAll' ? 'selected' : ''}>115 官方公告真題全集</option>
          </select>
        </div>
        <div class="check-grid">
          <label class="check-row"><input type="checkbox" data-expopt="separateKey" ${app.exportOpts.separateKey ? 'checked' : ''}><span>答案與詳解移至書末附錄（考前自測推薦）</span></label>
          <label class="check-row"><input type="checkbox" data-expopt="handwriteBox" ${app.exportOpts.handwriteBox ? 'checked' : ''}><span>每題下方預留 Apple Pencil 手寫劃記與驗算欄</span></label>
          <label class="check-row"><input type="checkbox" data-expopt="includeNotes" ${app.exportOpts.includeNotes ? 'checked' : ''}><span>併入已撰寫之個人筆記內容</span></label>
          <label class="check-row"><input type="checkbox" data-expopt="onlyCalc" ${app.exportOpts.onlyCalc ? 'checked' : ''}><span>僅篩選「計算與數據」題目</span></label>
        </div>
      </div>
      <div class="export-summary">
        <div class="kpi-stat" style="border-inline-start-color: var(--color-accent);">
          <span class="kpi-stat-value">${selected.length}</span>
          <span class="kpi-label">符合本次匯出條件之題數</span>
        </div>
        <button type="button" class="btn btn-primary" data-action="printPdf">${ICONS.print}<span>產生 GoodNotes 精裝 PDF</span></button>
        <button type="button" class="btn" data-action="exportMd">${ICONS.download}<span>匯出 Markdown 筆記檔</span></button>
      </div>
    </section>

    <h2 class="section-heading">題庫勘誤與清洗透明度報告（對比原 repo wertyjjj/iPAS_net_zero）</h2>
    <div class="kpi-strip">
      <div class="kpi-stat"><span class="kpi-stat-value">${s.subjectFixes}</span><span class="kpi-label">跨科目/主題修正</span></div>
      <div class="kpi-stat"><span class="kpi-stat-value">${s.optionPatches}</span><span class="kpi-label">缺選項殘題補全</span></div>
      <div class="kpi-stat"><span class="kpi-stat-value">${s.ocrFixes}</span><span class="kpi-label">OCR 錯字修復</span></div>
      <div class="kpi-stat"><span class="kpi-stat-value">${s.titleFixes}</span><span class="kpi-label">試卷標題修正</span></div>
      <div class="kpi-stat"><span class="kpi-stat-value">${s.alertsTotal}</span><span class="kpi-label">過時/疑義警示</span></div>
      <div class="kpi-stat"><span class="kpi-stat-value">${s.duplicateCopiesCollapsed}</span><span class="kpi-label">去重折疊題數</span></div>
    </div>

    <h3 class="section-heading" style="font-size: var(--text-title);">已補全之缺選項殘題（${s.optionPatches} 題）</h3>
    <div class="table-scroll">
      <table class="data-table"><thead><tr><th>題號</th><th>修復內容</th><th>說明</th></tr></thead><tbody>${patchRows}</tbody></table>
    </div>

    <h3 class="section-heading" style="font-size: var(--text-title);">已標記之法規過時 / 已廢止標準 / 官答疑義 / 低品質題（${s.alertsTotal} 則）</h3>
    <div class="table-scroll">
      <table class="data-table"><thead><tr><th>題號</th><th>類型</th><th>警示標題</th><th>題幹摘要</th></tr></thead><tbody>${alertRows}</tbody></table>
    </div>

    <h3 class="section-heading" style="font-size: var(--text-title);">已修正之跨科目與評鑑主題誤歸（${s.subjectFixes} 題）</h3>
    <div class="table-scroll">
      <table class="data-table"><thead><tr><th>題號</th><th>原分類</th><th>修正後</th><th>題幹摘要</th></tr></thead><tbody>${subRows}</tbody></table>
    </div>`;
}

/* ── View 0: Structured Curriculum Guide ─────────────────── */
function renderGuideView() {
  if (!app.guide || !Array.isArray(app.guide.chapters)) {
    return '<div class="state-box"><h3>講義載入中</h3><p>正在讀取 9 章零基礎完整講義與向量圖解。</p></div>';
  }
  const chapters = app.guide.chapters;
  const idx = Math.max(0, chapters.findIndex((c) => c.id === app.activeChapterId));
  const ch = chapters[idx];
  const prevCh = idx > 0 ? chapters[idx - 1] : null;
  const nextCh = idx < chapters.length - 1 ? chapters[idx + 1] : null;
  const completedMap = (app.state.reading && app.state.reading.completedChapters) || {};
  const isDone = Boolean(completedMap[ch.id] && completedMap[ch.id].done);
  const doneCount = chapters.filter((c) => completedMap[c.id] && completedMap[c.id].done).length;

  const tocHtml = chapters
    .map((c) => {
      const done = Boolean(completedMap[c.id] && completedMap[c.id].done);
      return `<button type="button" class="guide-toc-btn" data-guide-ch="${esc(c.id)}" aria-current="${c.id === ch.id}">
        <span class="guide-toc-code">${esc(c.code)}</span>
        <span>${esc(c.title)}</span>
        <span class="guide-toc-done">${done ? '已讀' : ''}</span>
      </button>`;
    })
    .join('');

  const sectionsHtml = ch.sections
    .map((s) => {
      const bodyHtml = s.body ? `<p>${esc(s.body)}</p>` : '';
      const bulletsHtml = s.bullets
        ? `<ul class="guide-bullets">${s.bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>`
        : '';
      const tableHtml = s.table
        ? `<div class="table-scroll"><table class="data-table"><thead><tr>${s.table.headers.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${s.table.rows.map((row) => `<tr>${row.map((cell) => `<td>${esc(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`
        : '';
      const calloutHtml = s.callout
        ? `<div class="guide-callout ${s.callout.type === 'warn' ? 'is-warn' : s.callout.type === 'danger' ? 'is-danger' : ''}"><strong>${esc(s.callout.title)}</strong><p style="margin: 0; font-size: var(--text-sm);">${esc(s.callout.body)}</p></div>`
        : '';
      return `<section class="guide-section" id="${esc(s.id)}" data-sec-id="${esc(s.id)}">
        <h3>${esc(s.heading)}</h3>
        ${bodyHtml}
        ${bulletsHtml}
        ${tableHtml}
        ${calloutHtml}
      </section>`;
    })
    .join('');

  const resumeBannerHtml = app.resumeBannerText
    ? `<div class="guide-resume-bar" role="status">
        <span>${esc(app.resumeBannerText)}</span>
        <button type="button" class="btn btn-sm" data-action="dismissResume">知道了</button>
      </div>`
    : '';

  const drillBtnHtml =
    ch.id === 'ch8-formulas'
      ? `<button type="button" class="btn btn-primary btn-sm" data-action="drillChapter" data-ch-id="${esc(ch.id)}" data-codes="" data-drill-sj="">立刻刷計算與數據題</button>`
      : ch.topicCodes && ch.topicCodes.length > 0
      ? `<button type="button" class="btn btn-primary btn-sm" data-action="drillChapter" data-ch-id="${esc(ch.id)}" data-codes="${esc(ch.topicCodes.join(','))}" data-drill-sj="${esc(ch.subject)}">立刻刷本章真題</button>`
      : `<button type="button" class="btn btn-primary btn-sm" data-tab="practice">前往專注刷題</button>`;

  const seniorNoticeHtml =
    app.state.settings.level === '中級'
      ? `<div class="alert-band" role="note" style="margin-bottom: var(--space-md);">
          <strong>級別提示：本核心講義對齊「初級」官方評鑑大綱（L11101–L12205）</strong>
          中級涵蓋節能減碳技術與碳管理制度實務，建議搭配官網公告之中級學習指引與勘誤表複習。
          <div style="display: flex; gap: var(--space-xs); flex-wrap: wrap; margin-top: var(--space-xs);">
            <button type="button" class="btn btn-primary btn-sm" data-tab="practice">前往中級真題刷題</button>
            <a class="btn btn-sm" href="${SENIOR_ERRATA_PDF}" target="_blank" rel="noopener">開啟官方中級學習指引勘誤表 PDF</a>
          </div>
        </div>`
      : '';

  return `
    <div class="view-head">
      <h1>iPAS 初級零基礎完整講義</h1>
      <div class="view-meta">
        <span class="meta-stat">閱讀進度 <strong>${doneCount} / ${chapters.length}</strong> 章</span>
        <a class="btn btn-sm" href="docs/iPAS_初級淨零碳規劃管理師_零基礎完整講義.pdf" download>
          ${ICONS.download}<span>下載完整講義 PDF</span>
        </a>
      </div>
    </div>

    ${seniorNoticeHtml}
    ${resumeBannerHtml}

    <div class="guide-layout">
      <aside class="guide-toc" aria-label="講義目錄">
        <h2 class="guide-toc-head">章節目錄（9 章）</h2>
        <div class="guide-toc-list">${tocHtml}</div>
        <div style="border-top: var(--rule-hair) solid var(--color-rule); padding-top: var(--space-xs); font-size: var(--text-xs); color: var(--color-muted); line-height: 1.5;">
          系統會自動記錄閱讀章節與段落，並透過雲端同步至你的手機與 iPad。
        </div>
      </aside>

      <article class="guide-article">
        <div class="guide-ch-head">
          <h2>${esc(ch.code)} ${esc(ch.title)}</h2>
          <div class="q-meta-row" style="border-bottom: 0; padding-bottom: 0; margin-bottom: var(--space-xs);">
            <span class="tag-chip is-official">${esc(ch.subject)}</span>
            ${(ch.topicCodes || []).map((tc) => `<span class="tag-chip mono">${esc(tc)}</span>`).join('')}
            <span class="tag-chip">建議閱讀 ${ch.readMinutes} 分鐘</span>
          </div>
          <p class="guide-summary">${esc(ch.summary)}</p>
        </div>

        <figure class="guide-diagram">
          ${ch.diagramSvg}
          <figcaption>${esc(ch.diagramTitle)}</figcaption>
        </figure>

        ${sectionsHtml}

        <div class="guide-takeaways">
          <h3>本章考前速記重點</h3>
          <ul>${(ch.takeaways || []).map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
        </div>

        <div class="guide-nav-footer">
          <div style="display: flex; gap: var(--space-xs); flex-wrap: wrap;">
            <button type="button" class="btn btn-sm ${isDone ? 'btn-primary' : ''}" data-action="toggleGuideDone" data-ch="${esc(ch.id)}" aria-pressed="${isDone}">${isDone ? '已完成本章閱讀' : '標記本章已讀完'}</button>
            ${drillBtnHtml}
          </div>
          <div style="display: flex; gap: var(--space-xs); flex-wrap: wrap;">
            ${prevCh ? `<button type="button" class="btn btn-sm" data-guide-ch="${esc(prevCh.id)}">上一章</button>` : ''}
            ${nextCh ? `<button type="button" class="btn btn-sm" data-guide-ch="${esc(nextCh.id)}">下一章：${esc(nextCh.code)}</button>` : ''}
          </div>
        </div>
      </article>
    </div>`;
}

function disconnectGuideObserver() {
  if (app.guideObserver) {
    app.guideObserver.disconnect();
    app.guideObserver = null;
  }
}

function attachGuideObserver() {
  disconnectGuideObserver();
  if (app.tab !== 'guide') return;
  const sections = document.querySelectorAll('.guide-section[data-sec-id]');
  if (!sections.length || typeof IntersectionObserver === 'undefined') return;

  if (app.pendingScrollSectionId) {
    const target = document.getElementById(app.pendingScrollSectionId);
    app.pendingScrollSectionId = '';
    if (target) {
      setTimeout(() => target.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
      if (app.resumeBannerText) showToast(app.resumeBannerText);
    }
  }

  app.guideObserver = new IntersectionObserver(
    (entries) => {
      const visible = entries.find((en) => en.isIntersecting);
      if (!visible) return;
      const secId = visible.target.dataset.secId;
      if (secId && secId !== app.state.reading.lastSectionId) {
        clearTimeout(app.guideScrollTimer);
        app.guideScrollTimer = setTimeout(() => {
          saveReadingPos(app.activeChapterId, secId);
        }, 450);
      }
    },
    { rootMargin: '-18% 0px -60% 0px', threshold: 0.05 }
  );
  sections.forEach((el) => app.guideObserver.observe(el));
}

/* ── Main Render Dispatcher ──────────────────────────────── */
function render() {
  applyTheme();
  updateTopbar();
  updateSyncUi();
  disconnectGuideObserver();
  const root = $('#viewRoot');
  if (app.tab === 'guide' && app.guide) {
    root.innerHTML = renderGuideView();
    attachGuideObserver();
    syncUrl();
    return;
  }
  if (!app.bank) return;
  if (app.tab === 'practice') root.innerHTML = renderPracticeView();
  else if (app.tab === 'mock') root.innerHTML = renderMockView();
  else if (app.tab === 'weakness') root.innerHTML = renderWeaknessView();
  else root.innerHTML = renderExportView();
  syncUrl();
}

function renderExamPresetsDialog() {
  const list = $('#examPresetList');
  if (!list) return;
  list.innerHTML = EXAM_PRESETS.map((p) => {
    const active = app.state.settings.examDate === p.examDate && app.state.settings.examLabel === p.label;
    return `
      <button type="button" class="preset-btn" data-exam-preset="${esc(p.id)}" aria-pressed="${active}">
        <div>
          <strong style="display: block; font-size: var(--text-sm);">${esc(p.label)}</strong>
          <span style="font-size: var(--text-xs); color: var(--color-muted);">報名期間：${esc(p.regWindow)}</span>
        </div>
        <span class="mono" style="font-weight: 700; color: var(--color-accent-text);">${esc(p.examDate)}（${esc(p.weekday)}）</span>
      </button>`;
  }).join('');
  const customInput = $('#customExamDate');
  if (customInput) customInput.value = app.state.settings.examDate || '';
}

function handleQuestionSubmit(k) {
  const q = app.byKey.get(k);
  if (!q) return;
  const picked = app.drafts[k] || '';
  if (!picked) return;
  const res = gradeQuestion(q, picked, Boolean(app.revealed[k]));
  app.submitted[k] = res;
  const updated = updateMastery(app.state.records[k], res.outcome, Date.now());
  updated.lastAnswer = picked;
  applyRecordWithDedup(app.state, q, updated);
  persist();
  render();
}

function handlePickOption(k, letter) {
  const q = app.byKey.get(k);
  if (!q || app.submitted[k]) return;
  const cur = app.drafts[k] || '';
  let next = '';
  if (q.m) {
    next = cur.includes(letter) ? cur.replace(letter, '') : normalizeAnswer(cur + letter);
  } else {
    next = cur === letter ? '' : letter;
  }
  if (next) app.drafts[k] = next;
  else delete app.drafts[k];
  render();
}

/* ── Global Event Delegation ─────────────────────────────── */
function bindEvents() {
  document.addEventListener('click', (e) => {
    const closeBtn = e.target.closest('[data-close-dialog]');
    if (closeBtn) {
      const d = document.getElementById(closeBtn.dataset.closeDialog);
      if (d) d.close();
      return;
    }

    const zoomBtn = e.target.closest('[data-zoom-img]');
    if (zoomBtn) {
      const body = $('#lightboxBody');
      if (body) {
        body.innerHTML = `<img class="lightbox-img" src="${esc(zoomBtn.dataset.zoomImg)}" alt="官方試題附圖放大">`;
      }
      $('#dlgLightbox').showModal();
      return;
    }

    const presetBtn = e.target.closest('[data-exam-preset]');
    if (presetBtn) {
      const preset = EXAM_PRESETS.find((p) => p.id === presetBtn.dataset.examPreset);
      if (preset) {
        app.state.settings.examDate = preset.examDate;
        app.state.settings.examLabel = preset.label;
        persist();
        updateTopbar();
        renderExamPresetsDialog();
        $('#dlgExam').close();
        showToast(`已設定倒數目標：${preset.label}（${preset.examDate}）`);
      }
      return;
    }

    const lvBtn = e.target.closest('[data-level]');
    if (lvBtn) {
      if (app.state.settings.level !== lvBtn.dataset.level) {
        app.state.settings.level = lvBtn.dataset.level;
        app.filters.subject = '';
        app.filters.topic = '';
        app.filters.topicCodes = [];
        app.filters.paperId = '';
        persist();
        recomputeFiltered(true);
        render();
      }
      return;
    }

    const guideChBtn = e.target.closest('[data-guide-ch]');
    if (guideChBtn) {
      app.activeChapterId = guideChBtn.dataset.guideCh;
      app.pendingScrollSectionId = '';
      app.resumeBannerText = '';
      saveReadingPos(app.activeChapterId, '');
      render();
      window.scrollTo({ top: 0 });
      return;
    }

    const tabBtn = e.target.closest('[data-tab]');
    if (tabBtn) {
      app.tab = tabBtn.dataset.tab;
      recomputeFiltered(false);
      recordTabAndPracticeResume();
      render();
      return;
    }

    const sjBtn = e.target.closest('[data-sj]');
    if (sjBtn) {
      app.filters.subject = sjBtn.dataset.sj;
      app.filters.topic = '';
      app.filters.topicCodes = [];
      app.filters.paperId = '';
      recomputeFiltered(true);
      render();
      return;
    }

    const queueBtn = e.target.closest('[data-queue]');
    if (queueBtn) {
      app.queueTab = queueBtn.dataset.queue;
      render();
      return;
    }

    const toggleBtn = e.target.closest('[data-toggle]');
    if (toggleBtn) {
      const key = toggleBtn.dataset.toggle;
      if (key === 'dedup' || key === 'hideOutdated') {
        app.state.settings[key] = !app.state.settings[key];
        persist();
      } else if (key === 'viewMode') {
        app.state.settings.viewMode = app.state.settings.viewMode === 'focus' ? 'sheet' : 'focus';
        persist();
      } else if (key === 'multiOnly' || key === 'hasAlert') {
        app.filters[key] = !app.filters[key];
      }
      recomputeFiltered(true);
      render();
      return;
    }

    const actBtn = e.target.closest('[data-action]');
    if (!actBtn) return;
    const act = actBtn.dataset.action;

    if (act === 'pick') return handlePickOption(actBtn.dataset.k, actBtn.dataset.o);
    if (act === 'submitQ') return handleQuestionSubmit(actBtn.dataset.k);
    if (act === 'revealQ') {
      const k = actBtn.dataset.k;
      app.revealed[k] = true;
      const q = app.byKey.get(k);
      if (q) {
        const updated = updateMastery(app.state.records[k], 'peeked', Date.now());
        applyRecordWithDedup(app.state, q, updated);
        persist();
      }
      render();
      return;
    }
    if (act === 'retryQ') {
      const k = actBtn.dataset.k;
      delete app.drafts[k];
      delete app.submitted[k];
      delete app.revealed[k];
      render();
      return;
    }
    if (act === 'starQ') {
      const on = toggleStar(app.state, actBtn.dataset.k);
      persist();
      render();
      showToast(on ? '已加入星號重點' : '已取消星號標記');
      return;
    }
    if (act === 'prevQ' && app.focusIdx > 0) {
      app.focusIdx -= 1;
      recordTabAndPracticeResume();
      render();
      return;
    }
    if (act === 'nextQ' && app.focusIdx < app.filtered.length - 1) {
      app.focusIdx += 1;
      recordTabAndPracticeResume();
      render();
      return;
    }
    if (act === 'jumpQ') {
      const idx = Number(actBtn.dataset.idx);
      app.focusIdx = idx;
      if (app.state.settings.viewMode === 'sheet') {
        app.sheetPage = Math.floor(idx / SHEET_PAGE_SIZE);
      }
      recordTabAndPracticeResume();
      render();
      return;
    }
    if (act === 'sheetPrev' && app.sheetPage > 0) {
      app.sheetPage -= 1;
      recordTabAndPracticeResume();
      render();
      window.scrollTo({ top: 0 });
      return;
    }
    if (act === 'sheetNext') {
      app.sheetPage += 1;
      recordTabAndPracticeResume();
      render();
      window.scrollTo({ top: 0 });
      return;
    }
    if (act === 'dismissResume') {
      app.resumeBannerText = '';
      render();
      return;
    }
    if (act === 'toggleGuideDone') {
      const chId = actBtn.dataset.ch;
      const prev = app.state.reading.completedChapters[chId];
      const nextDone = !(prev && prev.done);
      app.state.reading.completedChapters[chId] = { done: nextDone, updatedAt: Date.now() };
      app.state.reading.updatedAt = Date.now();
      persist();
      render();
      showToast(nextDone ? '已標記本章讀完並同步至雲端' : '已取消完成標記');
      return;
    }
    if (act === 'clearTopicCodes') {
      app.filters.topicCodes = [];
      recomputeFiltered(true);
      recordTabAndPracticeResume();
      render();
      return;
    }
    if (act === 'drillChapter') {
      const chId = actBtn.dataset.chId || '';
      const codes = (actBtn.dataset.codes || '').split(',').filter(Boolean);
      const sj = actBtn.dataset.drillSj;
      app.state.settings.level = '初級';
      app.state.settings.source = 'all';
      app.filters = {
        subject: sj === '科目一' || sj === '科目二' ? sj : '',
        topic: '',
        topicCodes: [],
        tag: chId === 'ch8-formulas' ? 'calculation' : '',
        paperId: '',
        status: 'all',
        search: '',
        multiOnly: false,
        hasAlert: false,
      };
      if (codes.length === 1) {
        const match = app.bank.questions.find((q) => q.lv === '初級' && q.tp.startsWith(`${codes[0]} `));
        if (match) app.filters.topic = match.tp;
      } else if (codes.length > 1) {
        app.filters.topicCodes = codes;
      }
      app.tab = 'practice';
      app.state.settings.viewMode = 'focus';
      recomputeFiltered(true);
      recordTabAndPracticeResume();
      render();
      window.scrollTo({ top: 0 });
      return;
    }
    if (act === 'clearFilters') {
      app.filters = { subject: '', topic: '', topicCodes: [], tag: '', paperId: '', status: 'all', search: '', multiOnly: false, hasAlert: false };
      recomputeFiltered(true);
      render();
      return;
    }
    if (act === 'showAllSources') {
      app.state.settings.source = 'all';
      app.state.settings.hideOutdated = false;
      persist();
      recomputeFiltered(true);
      render();
      return;
    }
    if (act === 'drillTopic') {
      app.filters.topic = actBtn.dataset.tp;
      app.filters.subject = '';
      app.filters.status = 'all';
      app.state.settings.source = 'all';
      app.tab = 'practice';
      app.state.settings.viewMode = 'focus';
      recomputeFiltered(true);
      render();
      return;
    }
    if (act === 'openQueueItem') {
      const k = actBtn.dataset.k;
      const q = app.byKey.get(k);
      if (q) {
        app.state.settings.level = q.lv;
        app.state.settings.source = 'all';
        app.filters = { subject: '', topic: '', topicCodes: [], tag: '', paperId: '', status: 'all', search: '', multiOnly: false, hasAlert: false };
        app.tab = 'practice';
        app.state.settings.viewMode = 'focus';
        recomputeFiltered(true);
        const foundIdx = app.filtered.findIndex((x) => x.k === k);
        if (foundIdx >= 0) app.focusIdx = foundIdx;
        render();
      }
      return;
    }
    if (act === 'gotoWrongQueue') {
      app.tab = 'weakness';
      app.queueTab = 'wrong';
      render();
      return;
    }
    if (act === 'startMock') return beginMockExam(actBtn.dataset.mode);
    if (act === 'mockSection') {
      app.mock.currentSection = Number(actBtn.dataset.idx);
      app.mock.currentIdx = 0;
      render();
      return;
    }
    if (act === 'mockJump') {
      app.mock.currentIdx = Number(actBtn.dataset.idx);
      render();
      return;
    }
    if (act === 'mockPrev' && app.mock.currentIdx > 0) {
      app.mock.currentIdx -= 1;
      render();
      return;
    }
    if (act === 'mockNext') {
      const len = app.mock.sections[app.mock.currentSection].keys.length;
      if (app.mock.currentIdx < len - 1) app.mock.currentIdx += 1;
      render();
      return;
    }
    if (act === 'mockPick') {
      const k = actBtn.dataset.k;
      const letter = actBtn.dataset.o;
      const q = app.byKey.get(k);
      if (!q) return;
      const cur = app.mock.answers[k] || '';
      const next = q.m
        ? cur.includes(letter) ? cur.replace(letter, '') : normalizeAnswer(cur + letter)
        : cur === letter ? '' : letter;
      if (next) app.mock.answers[k] = next;
      else delete app.mock.answers[k];
      saveMockSession();
      render();
      return;
    }
    if (act === 'mockFlag') {
      const k = actBtn.dataset.k;
      if (app.mock.flags[k]) delete app.mock.flags[k];
      else app.mock.flags[k] = true;
      saveMockSession();
      render();
      return;
    }
    if (act === 'mockSubmit') {
      const unanswered = app.mock.sections.reduce(
        (sum, s) => sum + s.keys.filter((k) => !app.mock.answers[k]).length,
        0
      );
      if (unanswered > 0) {
        app.mockPendingSubmit = true;
        render();
      } else {
        finishMockExam(false);
      }
      return;
    }
    if (act === 'mockConfirmSubmit') return finishMockExam(false);
    if (act === 'mockCancelSubmit') {
      app.mockPendingSubmit = false;
      render();
      return;
    }
    if (act === 'exitMock') {
      stopMockTimer();
      app.mock = null;
      app.mockPendingSubmit = false;
      saveMockSession();
      render();
      return;
    }
    if (act === 'printPdf') return triggerGoodNotesPrint();
    if (act === 'exportMd') return downloadMarkdownExport();
    if (act === 'retryLoad') return loadBank();
  });

  document.addEventListener('change', (e) => {
    const t = e.target;
    if (t.id === 'selSource') {
      app.state.settings.source = t.value;
      persist();
      recomputeFiltered(true);
      render();
    } else if (t.id === 'selTopic') {
      app.filters.topic = t.value;
      app.filters.topicCodes = [];
      recomputeFiltered(true);
      render();
    } else if (t.id === 'selTag') {
      app.filters.tag = t.value;
      recomputeFiltered(true);
      render();
    } else if (t.id === 'selStatus') {
      app.filters.status = t.value;
      recomputeFiltered(true);
      render();
    } else if (t.id === 'selPaper') {
      app.filters.paperId = t.value;
      recomputeFiltered(true);
      render();
    } else if (t.id === 'selExportScope') {
      app.exportOpts.scope = t.value;
      render();
    } else if (t.dataset && t.dataset.expopt) {
      app.exportOpts[t.dataset.expopt] = t.checked;
      render();
    } else if (t.id === 'inputImportJson' && t.files && t.files[0]) {
      t.files[0].text().then((txt) => {
        try {
          const incoming = decodeSyncCode(txt);
          app.state = mergeState(app.state, incoming);
          persist();
          recomputeFiltered(false);
          render();
          $('#dlgSync').close();
          showToast('已成功合併匯入備份檔');
        } catch (err) {
          showToast(`匯入失敗：${err.message}`);
        }
      });
      t.value = '';
    }
  });

  let searchTimer = null;
  document.addEventListener('input', (e) => {
    const t = e.target;
    if (t.id === 'inpSearch') {
      app.filters.search = t.value;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        recomputeFiltered(true);
        const pos = t.selectionStart;
        render();
        const nextInp = $('#inpSearch');
        if (nextInp) {
          nextInp.focus();
          try {
            nextInp.setSelectionRange(pos, pos);
          } catch {}
        }
      }, 150);
    } else if (t.dataset && t.dataset.noteFor) {
      setNote(app.state, t.dataset.noteFor, t.value);
      persist();
    }
  });

  // Topbar static controls
  $('#btnTheme').addEventListener('click', () => {
    app.state.settings.theme = effectiveTheme() === 'dark' ? 'light' : 'dark';
    persist();
    applyTheme();
  });

  $('#btnExamDate').addEventListener('click', () => {
    renderExamPresetsDialog();
    $('#dlgExam').showModal();
  });

  $('#btnSaveCustomDate').addEventListener('click', () => {
    const val = $('#customExamDate').value;
    if (!val) return;
    app.state.settings.examDate = val;
    app.state.settings.examLabel = '自訂目標日';
    persist();
    updateTopbar();
    $('#dlgExam').close();
    showToast(`已設定自訂倒數日：${val}`);
  });

  $('#btnShortcuts').addEventListener('click', () => $('#dlgShortcuts').showModal());

  $('#btnSync').addEventListener('click', () => {
    $('#resetConfirmRow').hidden = true;
    const roomInput = $('#syncRoomInput');
    if (roomInput) roomInput.value = app.state.settings.roomId || DEFAULT_ROOM_ID;
    updateSyncUi();
    $('#dlgSync').showModal();
  });

  $('#btnApplyRoom').addEventListener('click', () => {
    const val = ($('#syncRoomInput').value || '').trim();
    if (!isValidRoomId(val)) {
      showToast('房號格式不符：限 4 至 64 碼英數字、底線（_）或連字號（-）');
      return;
    }
    app.state.settings.roomId = val;
    persist(false);
    if (app.cloudSync) app.cloudSync.switchRoom(val);
    updateSyncUi();
    showToast(`已切換雲端同步房號：${val}`);
  });

  $('#btnForceSync').addEventListener('click', async () => {
    if (!app.cloudSync) return;
    showToast('正在雙向同步雲端資料…');
    await app.cloudSync.pullNow();
    const ok = await app.cloudSync.pushNow();
    updateSyncUi();
    showToast(ok ? '已完成雙向雲端同步' : '目前離線，進度已暫存於本機');
  });

  $('#btnCopySyncCode').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(encodeSyncCode(app.state));
      showToast('已複製同步碼（可貼至手機或 iPad 合併匯入）');
    } catch {
      $('#syncCodeInput').value = encodeSyncCode(app.state);
      showToast('已將同步碼填入下方文字框，請手動複製');
    }
  });

  $('#btnCopySyncUrl').addEventListener('click', async () => {
    const url = `${location.origin}${location.pathname}#sync=${encodeURIComponent(encodeSyncCode(app.state))}`;
    try {
      await navigator.clipboard.writeText(url);
      showToast('已複製同步分享連結');
    } catch {
      $('#syncCodeInput').value = url;
      showToast('已將同步連結填入下方文字框，請手動複製');
    }
  });

  $('#btnDownloadJson').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(app.state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `ipas_netzero_backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    showToast('已下載 JSON 備份檔');
  });

  $('#btnApplySyncCode').addEventListener('click', () => {
    try {
      const incoming = decodeSyncCode($('#syncCodeInput').value);
      app.state = mergeState(app.state, incoming);
      persist();
      recomputeFiltered(false);
      render();
      $('#dlgSync').close();
      showToast('已完成時間戳合併匯入');
    } catch (err) {
      showToast(`匯入失敗：${err.message}`);
    }
  });

  $('#btnResetAllTrigger').addEventListener('click', () => {
    $('#resetConfirmRow').hidden = false;
  });
  $('#btnResetAllCancel').addEventListener('click', () => {
    $('#resetConfirmRow').hidden = true;
  });
  $('#btnResetAllConfirm').addEventListener('click', async () => {
    const prevTheme = app.state.settings.theme;
    const prevRoom = app.state.settings.roomId || DEFAULT_ROOM_ID;
    app.state = createDefaultState();
    app.state.settings.theme = prevTheme;
    app.state.settings.roomId = prevRoom;
    app.state.updatedAt = Date.now();
    app.activeChapterId = 'ch0-roadmap';
    app.resumeBannerText = '';
    app.drafts = {};
    app.submitted = {};
    app.revealed = {};
    persist(false);
    recomputeFiltered(true);
    render();
    $('#dlgSync').close();
    if (app.cloudSync) {
      const ok = await app.cloudSync.resetCloud(app.state);
      showToast(ok ? '已同步清空本機與雲端全部紀錄' : '已清除本機紀錄（目前離線，雲端尚未同步）');
    } else {
      showToast('已清除本機全部紀錄');
    }
  });

  // Keyboard shortcuts for rapid Focus Mode drilling
  document.addEventListener('keydown', (e) => {
    const tag = (e.target && e.target.tagName) || '';
    if (['INPUT', 'TEXTAREA', 'SELECT'].includes(tag) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (document.querySelector('dialog[open]')) return;

    if (e.key === '?') {
      e.preventDefault();
      $('#dlgShortcuts').showModal();
      return;
    }

    if (app.tab !== 'practice' || app.state.settings.viewMode !== 'focus' || app.filtered.length === 0) return;
    const q = app.filtered[app.focusIdx];
    const lower = e.key.toLowerCase();

    if (['1', '2', '3', '4'].includes(e.key)) {
      e.preventDefault();
      handlePickOption(q.k, LETTERS[Number(e.key) - 1]);
    } else if (['a', 'b', 'c', 'd'].includes(lower)) {
      e.preventDefault();
      handlePickOption(q.k, lower.toUpperCase());
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (app.submitted[q.k]) {
        if (app.focusIdx < app.filtered.length - 1) {
          app.focusIdx += 1;
          recordTabAndPracticeResume();
          render();
        }
      } else if (app.drafts[q.k]) {
        handleQuestionSubmit(q.k);
      }
    } else if (e.key === 'ArrowLeft' && app.focusIdx > 0) {
      e.preventDefault();
      app.focusIdx -= 1;
      recordTabAndPracticeResume();
      render();
    } else if (e.key === 'ArrowRight' && app.focusIdx < app.filtered.length - 1) {
      e.preventDefault();
      app.focusIdx += 1;
      recordTabAndPracticeResume();
      render();
    } else if (lower === 's') {
      e.preventDefault();
      toggleStar(app.state, q.k);
      persist();
      render();
    } else if (lower === 'r' && !app.submitted[q.k]) {
      e.preventDefault();
      app.revealed[q.k] = true;
      const updated = updateMastery(app.state.records[q.k], 'peeked', Date.now());
      applyRecordWithDedup(app.state, q, updated);
      persist();
      render();
    } else if (lower === 'n') {
      e.preventDefault();
      const noteEl = document.getElementById(`note-${q.k}`);
      if (noteEl) noteEl.focus();
    }
  });
}

function checkHashSync() {
  if (location.hash && location.hash.startsWith('#sync=')) {
    try {
      const code = decodeURIComponent(location.hash.slice(6));
      const incoming = decodeSyncCode(code);
      app.state = mergeState(app.state, incoming);
      persist();
      history.replaceState(null, '', location.pathname + location.search);
      showToast('已從同步連結自動合併跨裝置進度');
    } catch {
      showToast('網址中的同步碼無效，已忽略');
    }
  }
}

function restoreMockSession() {
  try {
    const raw = sessionStorage.getItem(MOCK_SESSION_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (saved && saved.status === 'running' && saved.remainingSec > 0) {
      app.mock = saved;
      startMockTimer();
    }
  } catch {
    sessionStorage.removeItem(MOCK_SESSION_KEY);
  }
}

function applyResumePracticePosition() {
  const rs = app.state.resume || {};
  if (rs.practiceKey) {
    const idx = app.filtered.findIndex((q) => q.k === rs.practiceKey);
    if (idx >= 0) {
      app.focusIdx = idx;
      app.sheetPage = Math.floor(idx / SHEET_PAGE_SIZE);
      return;
    }
  }
  if (Number.isFinite(rs.sheetPage)) {
    const maxPage = Math.max(0, Math.ceil(app.filtered.length / SHEET_PAGE_SIZE) - 1);
    app.sheetPage = Math.min(maxPage, Math.max(0, rs.sheetPage));
  }
}

function initCloudSync() {
  app.cloudSync = createCloudSync({
    getState: () => app.state,
    onStatus: (status, detail) => {
      app.syncStatus = status;
      app.syncDetail = detail;
      updateSyncUi();
    },
    onRemoteState: (merged, sourceLabel) => {
      const typing = document.activeElement && document.activeElement.tagName === 'TEXTAREA';
      app.state = merged;
      saveState(app.state);
      if (app.guide && merged.reading && merged.reading.lastChapterId) {
        const exists = app.guide.chapters.some((c) => c.id === merged.reading.lastChapterId);
        if (exists) app.activeChapterId = merged.reading.lastChapterId;
      }
      recomputeFiltered(false);
      applyResumePracticePosition();
      if (!typing) {
        render();
      } else {
        updateTopbar();
        updateSyncUi();
      }
      showToast(`已從「${sourceLabel}」更新最新進度`);
    },
  });
  app.cloudSync.start(app.state.settings.roomId || DEFAULT_ROOM_ID);
}

async function loadBank() {
  try {
    const [bankRes, auditRes, guideRes] = await Promise.all([
      fetch('data/bank.cleaned.json'),
      fetch('data/audit_report.json'),
      fetch('data/guide.json'),
    ]);
    if (!bankRes.ok || !auditRes.ok || !guideRes.ok) throw new Error(`HTTP ${bankRes.status}`);
    app.bank = await bankRes.json();
    app.audit = await auditRes.json();
    app.guide = await guideRes.json();
    app.byKey = new Map(app.bank.questions.map((q) => [q.k, q]));
    readUrlParams();
    restoreMockSession();
    recomputeFiltered(true);
    applyResumePracticePosition();
    render();
    initCloudSync();
  } catch (err) {
    const root = $('#viewRoot');
    root.innerHTML = `
      <div class="state-box" role="alert">
        <h3>題庫載入失敗</h3>
        <p>無法讀取本地題庫檔案（${esc(err.message)}）。請確認是透過 HTTP 伺服器開啟而非 file:// 協定，或按下方按鈕重試。</p>
        <button type="button" class="btn btn-primary" data-action="retryLoad">重新載入</button>
      </div>`;
  }
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

// Bootstrap
applyTheme();
checkHashSync();
bindEvents();
loadBank();
registerServiceWorker();

// Expose tiny debug hook for automated inspection without mutating behavior
window.__IPAS_STUDIO__ = { STORAGE_KEY };
