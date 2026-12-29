/**
 * Pure, DOM-free quiz & spaced-repetition engine for iPAS Net-Zero Studio.
 * Works identically in browser ES modules and Node.js test runner.
 */

export const LEITNER_INTERVAL_DAYS = Object.freeze([0, 1, 3, 7]);
export const DAY_MS = 86_400_000;

export const EXAM_PRESETS = Object.freeze([
  {
    id: '116-j1',
    level: '初級',
    label: '116年第1梯次（初級）',
    examDate: '2027-05-22',
    regWindow: '116/02/15 – 116/04/13 12:00',
    weekday: '六',
  },
  {
    id: '116-j2',
    level: '初級',
    label: '116年第2梯次（初級）',
    examDate: '2027-08-14',
    regWindow: '116/06/15 – 116/07/07 12:00',
    weekday: '六',
  },
  {
    id: '116-j3',
    level: '初級',
    label: '116年第3梯次（初級）',
    examDate: '2027-10-30',
    regWindow: '116/09/01 – 116/09/22 12:00',
    weekday: '六',
  },
  {
    id: '116-s1',
    level: '中級',
    label: '116年第1梯次（中級）',
    examDate: '2027-04-24',
    regWindow: '116/01/04 – 116/03/03 12:00',
    weekday: '六',
  },
  {
    id: '116-s2',
    level: '中級',
    label: '116年第2梯次（中級）',
    examDate: '2027-08-21',
    regWindow: '116/05/20 – 116/07/07 12:00',
    weekday: '六',
  },
]);

export const SUBJECT_NAMES = Object.freeze({
  初級: {
    科目一: '淨零碳規劃管理基礎概論',
    科目二: '淨零碳盤查規範與程序概要',
  },
  中級: {
    科目一: '節能減碳技術實務',
    科目二: '碳管理制度實務',
  },
});

export const TAG_LABELS = Object.freeze({
  calculation: '計算與數據',
  iso_standard: 'ISO 標準',
  law_taiwan: '臺灣法規',
  esg_finance: 'ESG 與金融',
});

export const SOURCE_LABELS = Object.freeze({
  official: '官方公告',
  sample: '官方樣題',
  other: '網友整理',
});

export const ALERT_LABELS = Object.freeze({
  deprecated_standard: '已廢止標準',
  outdated_figure: '法規或數據更新',
  disputed_official: '官方疑義題',
  low_quality_community: '低品質網友題',
});

export function normalizeAnswer(value) {
  if (!value) return '';
  const letters = Array.isArray(value) ? value.join('') : String(value);
  return [...new Set(letters.toUpperCase().replace(/[^ABCD]/g, ''))].sort().join('');
}

/**
 * Grade a single- or multi-select question.
 * Crucial integrity rule: if `wasRevealed` is true, outcome is 'peeked' so
 * users cannot inflate their true accuracy or Leitner mastery by peeking first.
 */
export function gradeQuestion(question, selected, wasRevealed = false) {
  const expected = normalizeAnswer(question.a);
  const picked = normalizeAnswer(selected);
  const exactMatch = picked.length > 0 && picked === expected;
  const outcome = wasRevealed ? 'peeked' : exactMatch ? 'correct' : 'wrong';
  return {
    correct: exactMatch,
    outcome,
    expected,
    selected: picked,
  };
}

/**
 * Leitner 4-tier spaced repetition updater (0 -> 1 -> 2 -> 3).
 * Preserves wrongCount/rightCount/peekCount history across retries.
 */
export function updateMastery(prev, outcome, nowMs = Date.now()) {
  const base = prev || {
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

  let mastery = Number.isFinite(base.mastery) ? base.mastery : 0;
  let rightCount = base.rightCount || 0;
  let wrongCount = base.wrongCount || 0;
  let peekCount = base.peekCount || 0;
  let nextReviewAt = base.nextReviewAt || 0;

  if (outcome === 'correct') {
    rightCount += 1;
    mastery = Math.min(LEITNER_INTERVAL_DAYS.length - 1, mastery + 1);
    nextReviewAt = nowMs + LEITNER_INTERVAL_DAYS[mastery] * DAY_MS;
  } else if (outcome === 'wrong') {
    wrongCount += 1;
    mastery = 0;
    nextReviewAt = nowMs;
  } else if (outcome === 'peeked') {
    peekCount += 1;
    if (nextReviewAt === 0) nextReviewAt = nowMs;
  }

  return {
    ...base,
    mastery,
    rightCount,
    wrongCount,
    peekCount,
    attempts: rightCount + wrongCount + peekCount,
    lastOutcome: outcome,
    nextReviewAt,
    updatedAt: nowMs,
  };
}

/**
 * Official iPAS passing criteria evaluation.
 * - 初級 dual-subject (both): average >= 70 AND each subject >= 60.
 * - 初級 single-subject: score >= 70.
 * - 中級: every tested subject >= 70.
 */
export function evaluateMockExam(level, mode, subjectResults) {
  const list = Array.isArray(subjectResults) ? subjectResults : [];
  if (list.length === 0) {
    return { passed: false, average: 0, subjects: [], ruleText: '尚無成績資料' };
  }

  const normalized = list.map((item) => {
    const score = item.total > 0 ? Math.round((item.correct / item.total) * 1000) / 10 : 0;
    return { ...item, score };
  });

  const avg = Math.round((normalized.reduce((acc, s) => acc + s.score, 0) / normalized.length) * 10) / 10;

  let passed = false;
  let ruleText = '';

  if (level === '初級' && mode === 'both' && normalized.length === 2) {
    passed = avg >= 70 && normalized.every((s) => s.score >= 60);
    ruleText = '初級同梯雙科：兩科總平均 ≥ 70 分，且單科均不得低於 60 分';
  } else if (level === '初級') {
    passed = normalized.every((s) => s.score >= 70);
    ruleText = '初級單科：單科成績須達 70 分（含）以上';
  } else {
    passed = normalized.every((s) => s.score >= 70);
    ruleText = '中級鑑定：科目一與科目二皆須分別達 70 分（含）以上';
  }

  return {
    passed,
    average: avg,
    subjects: normalized,
    ruleText,
  };
}

export function isExcludedByQuality(question) {
  return (question.alerts || []).some(
    (al) => al.code === 'deprecated_standard' || al.code === 'low_quality_community'
  );
}

export function isDueForReview(record, nowMs = Date.now()) {
  if (!record) return false;
  if ((record.wrongCount || 0) === 0 && (record.mastery || 0) >= 3) return false;
  if (record.lastOutcome === 'wrong') return true;
  if ((record.nextReviewAt || 0) > 0 && record.nextReviewAt <= nowMs) return true;
  return false;
}

export function filterQuestions(questions, filters = {}, state = {}, nowMs = Date.now()) {
  const records = state.records || {};
  const stars = state.stars || {};
  const notes = state.notes || {};
  const qLower = (filters.search || '').trim().toLowerCase();

  return questions.filter((item) => {
    if (filters.level && item.lv !== filters.level) return false;
    if (filters.subject && item.sj !== filters.subject) return false;
    if (filters.source && filters.source !== 'all' && item.src !== filters.source) return false;
    if (filters.topic && item.tp !== filters.topic) return false;
    if (Array.isArray(filters.topicCodes) && filters.topicCodes.length > 0) {
      const code = (item.tp || '').split(' ')[0];
      if (!filters.topicCodes.includes(code)) return false;
    }
    if (filters.paperId && item.pid !== filters.paperId) return false;
    if (filters.tag && !(item.tags || []).includes(filters.tag)) return false;
    if (filters.dedup && item.canonical === false) return false;
    if (filters.hideOutdated && isExcludedByQuality(item)) return false;
    if (filters.multiOnly && !item.m) return false;
    if (filters.hasAlert && (!item.alerts || item.alerts.length === 0)) return false;

    const rec = records[item.k];
    if (filters.status && filters.status !== 'all') {
      if (filters.status === 'due' && !isDueForReview(rec, nowMs)) return false;
      if (filters.status === 'wrong' && !(rec && (rec.wrongCount || 0) > 0)) return false;
      if (filters.status === 'unseen' && rec && (rec.attempts || 0) > 0) return false;
      if (filters.status === 'starred' && !stars[item.k]) return false;
      if (filters.status === 'mastered' && !(rec && rec.mastery >= 3)) return false;
      if (filters.status === 'hasNote' && !(notes[item.k] && notes[item.k].text && notes[item.k].text.trim())) {
        return false;
      }
    }

    if (qLower) {
      const hay = `${item.k} ${item.ptitle} ${item.tp} ${item.g || ''} ${item.q} ${item.o.join(' ')} ${item.ex || ''}`.toLowerCase();
      if (!hay.includes(qLower)) return false;
    }

    return true;
  });
}

export function computeTopicDiagnostics(questions, state = {}, nowMs = Date.now()) {
  const records = state.records || {};
  const map = new Map();

  for (const q of questions) {
    if (!map.has(q.tp)) {
      map.set(q.tp, {
        tp: q.tp,
        code: q.tp.split(' ')[0],
        name: q.tp.replace(/^L\d+\s+/, ''),
        sj: q.sj,
        total: 0,
        attempted: 0,
        pureAttempts: 0,
        pureCorrect: 0,
        wrongCount: 0,
        dueCount: 0,
        masteredCount: 0,
        questionsWithWrong: 0,
      });
    }
    const row = map.get(q.tp);
    row.total += 1;
    const rec = records[q.k];
    if (rec && (rec.attempts || 0) > 0) {
      row.attempted += 1;
      const rc = rec.rightCount || 0;
      const wc = rec.wrongCount || 0;
      row.pureAttempts += rc + wc;
      row.pureCorrect += rc;
      row.wrongCount += wc;
      if (wc > 0) row.questionsWithWrong += 1;
      if ((rec.mastery || 0) >= 3) row.masteredCount += 1;
      if (isDueForReview(rec, nowMs)) row.dueCount += 1;
    }
  }

  return [...map.values()]
    .map((row) => {
      const accuracy = row.pureAttempts > 0 ? Math.round((row.pureCorrect / row.pureAttempts) * 100) : null;
      const coverage = row.total > 0 ? Math.round((row.attempted / row.total) * 100) : 0;
      const weaknessScore =
        accuracy === null
          ? row.total * 0.25
          : (100 - accuracy) * 1.4 + row.dueCount * 12 + row.questionsWithWrong * 8;
      return { ...row, accuracy, coverage, weaknessScore };
    })
    .sort((a, b) => b.weaknessScore - a.weaknessScore || a.code.localeCompare(b.code));
}

export function shuffleWithRng(list, rng = Math.random) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Build a balanced mock exam paper of unique canonical questions.
 * Prioritizes official questions; fills remaining slots from clean non-deprecated questions.
 */
export function buildMockPaper(questions, { level, subject, source = 'official', count = 50, rng = Math.random }) {
  const pool = questions.filter(
    (q) =>
      q.lv === level &&
      q.sj === subject &&
      q.canonical !== false &&
      !isExcludedByQuality(q)
  );

  let selected = [];
  if (source === 'official') {
    const official = shuffleWithRng(pool.filter((q) => q.src === 'official'), rng);
    const others = shuffleWithRng(pool.filter((q) => q.src !== 'official'), rng);
    selected = [...official, ...others].slice(0, count);
  } else {
    selected = shuffleWithRng(pool, rng).slice(0, count);
  }

  return selected;
}

export function daysUntilDate(isoDate, nowMs = Date.now()) {
  if (!isoDate) return null;
  const target = new Date(`${isoDate}T00:00:00+08:00`).getTime();
  if (!Number.isFinite(target)) return null;
  const today = new Date(nowMs);
  const twMidnight = new Date(
    Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()) - 8 * 3600 * 1000
  );
  const diff = Math.ceil((target - twMidnight.getTime()) / DAY_MS);
  return diff;
}
