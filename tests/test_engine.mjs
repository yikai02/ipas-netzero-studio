import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DAY_MS,
  gradeQuestion,
  updateMastery,
  evaluateMockExam,
  filterQuestions,
  computeTopicDiagnostics,
} from '../public/js/quiz-engine.js';

import {
  createDefaultState,
  applyRecordWithDedup,
  mergeState,
  encodeSyncCode,
  decodeSyncCode,
} from '../public/js/storage.js';

test('gradeQuestion: single and multi-select strictness', () => {
  const single = { a: 'B', m: false };
  assert.deepEqual(gradeQuestion(single, 'B', false), {
    correct: true,
    outcome: 'correct',
    expected: 'B',
    selected: 'B',
  });
  assert.equal(gradeQuestion(single, 'C', false).outcome, 'wrong');

  const multi = { a: 'AC', m: true };
  assert.equal(gradeQuestion(multi, 'CA', false).outcome, 'correct');
  assert.equal(gradeQuestion(multi, 'A', false).outcome, 'wrong');
  assert.equal(gradeQuestion(multi, 'ACD', false).outcome, 'wrong');
});

test('gradeQuestion: peeking prevents accuracy inflation', () => {
  const q = { a: 'D', m: false };
  const res = gradeQuestion(q, 'D', true);
  assert.equal(res.outcome, 'peeked');
  assert.equal(res.correct, true);
});

test('updateMastery: Leitner progression, regression, and peeked behavior', () => {
  const t0 = 1_700_000_000_000;
  let rec = updateMastery(null, 'correct', t0);
  assert.equal(rec.mastery, 1);
  assert.equal(rec.rightCount, 1);
  assert.equal(rec.nextReviewAt, t0 + 1 * DAY_MS);

  rec = updateMastery(rec, 'correct', t0);
  assert.equal(rec.mastery, 2);
  assert.equal(rec.nextReviewAt, t0 + 3 * DAY_MS);

  rec = updateMastery(rec, 'correct', t0);
  assert.equal(rec.mastery, 3);
  assert.equal(rec.nextReviewAt, t0 + 7 * DAY_MS);

  // Peeking should not change mastery or right/wrong counters
  const afterPeek = updateMastery(rec, 'peeked', t0 + 1000);
  assert.equal(afterPeek.mastery, 3);
  assert.equal(afterPeek.peekCount, 1);
  assert.equal(afterPeek.rightCount, 3);

  // Wrong answer resets mastery to 0 and preserves wrongCount
  rec = updateMastery(afterPeek, 'wrong', t0 + 2000);
  assert.equal(rec.mastery, 0);
  assert.equal(rec.wrongCount, 1);
  assert.equal(rec.rightCount, 3);
  assert.equal(rec.nextReviewAt, t0 + 2000);
});

test('evaluateMockExam: official iPAS passing criteria boundaries', () => {
  // 初級 dual: avg >= 70 && each >= 60
  assert.equal(
    evaluateMockExam('初級', 'both', [
      { subject: '科目一', correct: 40, total: 50 }, // 80
      { subject: '科目二', correct: 30, total: 50 }, // 60 -> avg 70
    ]).passed,
    true
  );
  assert.equal(
    evaluateMockExam('初級', 'both', [
      { subject: '科目一', correct: 45, total: 50 }, // 90
      { subject: '科目二', correct: 29, total: 50 }, // 58 (< 60) -> fail!
    ]).passed,
    false
  );
  assert.equal(
    evaluateMockExam('初級', 'both', [
      { subject: '科目一', correct: 35, total: 50 }, // 70
      { subject: '科目二', correct: 34, total: 50 }, // 68 -> avg 69 -> fail!
    ]).passed,
    false
  );

  // 初級 single: >= 70
  assert.equal(
    evaluateMockExam('初級', 'single', [{ subject: '科目一', correct: 35, total: 50 }]).passed,
    true
  );
  assert.equal(
    evaluateMockExam('初級', 'single', [{ subject: '科目一', correct: 34, total: 50 }]).passed,
    false
  );

  // 中級: every subject >= 70
  assert.equal(
    evaluateMockExam('中級', 'both', [
      { subject: '科目一', correct: 35, total: 50 },
      { subject: '科目二', correct: 35, total: 50 },
    ]).passed,
    true
  );
  assert.equal(
    evaluateMockExam('中級', 'both', [
      { subject: '科目一', correct: 44, total: 50 },
      { subject: '科目二', correct: 34, total: 50 },
    ]).passed,
    false
  );
});

test('filterQuestions: dedup and hideOutdated work correctly', () => {
  const qs = [
    { k: '1', lv: '初級', sj: '科目一', src: 'official', tp: 'L11101 A', pid: 'p1', q: 'q1', o: ['a','b','c','d'], alerts: [], tags: ['esg_finance'], canonical: true },
    { k: '2', lv: '初級', sj: '科目一', src: 'other', tp: 'L11101 A', pid: 'p2', q: 'q1 dup', o: ['a','b','c','d'], alerts: [], tags: [], canonical: false },
    { k: '3', lv: '初級', sj: '科目一', src: 'other', tp: 'L11203 C', pid: '121964', q: 'PAS 2060', o: ['a','b','c','d'], alerts: [{ code: 'deprecated_standard' }], tags: ['iso_standard'], canonical: true },
  ];
  assert.deepEqual(
    filterQuestions(qs, { level: '初級', source: 'all', dedup: true, hideOutdated: true }, {}).map((x) => x.k),
    ['1']
  );
  assert.deepEqual(
    filterQuestions(qs, { level: '初級', source: 'all', dedup: false, hideOutdated: false }, {}).map((x) => x.k),
    ['1', '2', '3']
  );
  assert.deepEqual(
    filterQuestions(qs, { level: '初級', source: 'all', topicCodes: ['L11101'] }, {}).map((x) => x.k),
    ['1', '2']
  );
});

test('computeTopicDiagnostics excludes peeked attempts from pure accuracy', () => {
  const qs = [
    { k: 'a', sj: '科目一', tp: 'L11101 氣候會議' },
    { k: 'b', sj: '科目一', tp: 'L11101 氣候會議' },
  ];
  const state = {
    records: {
      a: { mastery: 1, rightCount: 1, wrongCount: 0, peekCount: 0, attempts: 1, lastOutcome: 'correct', nextReviewAt: 0 },
      b: { mastery: 0, rightCount: 0, wrongCount: 0, peekCount: 3, attempts: 3, lastOutcome: 'peeked', nextReviewAt: 0 },
    },
  };
  const diag = computeTopicDiagnostics(qs, state, 1000);
  assert.equal(diag[0].attempted, 2);
  assert.equal(diag[0].pureAttempts, 1);
  assert.equal(diag[0].accuracy, 100);
});

test('storage: dedup mirroring, timestamp merge & sync code roundtrip', () => {
  const s1 = createDefaultState();
  applyRecordWithDedup(
    s1,
    { k: 'q1', dupPeers: ['q1-dup'] },
    { mastery: 2, rightCount: 2, wrongCount: 0, peekCount: 0, attempts: 2, lastOutcome: 'correct', nextReviewAt: 9999, updatedAt: 500 }
  );
  assert.equal(s1.records['q1-dup'].mastery, 2);
  s1.notes['q1'] = { text: '新的筆記', updatedAt: 800 };

  const s2 = createDefaultState();
  s2.notes['q1'] = { text: '舊的筆記', updatedAt: 400 };
  s2.notes['q2'] = { text: '另一裝置筆記', updatedAt: 900 };
  s2.records['q1'] = { mastery: 0, rightCount: 0, wrongCount: 1, peekCount: 0, attempts: 1, lastOutcome: 'wrong', nextReviewAt: 1000, updatedAt: 600 };

  const merged = mergeState(s1, s2);
  assert.equal(merged.notes['q1'].text, '新的筆記');
  assert.equal(merged.notes['q2'].text, '另一裝置筆記');
  assert.equal(merged.records['q1'].mastery, 0); // timestamp 600 > 500

  const code = encodeSyncCode(merged);
  assert.ok(code.startsWith('IPAS1.'));
  const decoded = decodeSyncCode(code);
  assert.equal(decoded.notes['q1'].text, '新的筆記');
  assert.equal(decoded.notes['q2'].text, '另一裝置筆記');
});

test('storage: reading & resume auto-save timestamp merge', () => {
  const local = createDefaultState();
  local.reading = {
    lastChapterId: 'ch2-taiwan-netzero',
    lastSectionId: 'ch2-law',
    completedChapters: {
      'ch0-roadmap': { done: true, updatedAt: 1000 },
      'ch1-climate-cop': { done: false, updatedAt: 200 },
    },
    updatedAt: 500,
  };
  local.resume = {
    lastTab: 'practice',
    practiceKey: '144865:8',
    practiceFilters: { subject: '科目二' },
    sheetPage: 2,
    updatedAt: 900,
  };

  const remote = createDefaultState();
  remote.reading = {
    lastChapterId: 'ch4-cbam-pricing',
    lastSectionId: 'ch4-cbam',
    completedChapters: {
      'ch1-climate-cop': { done: true, updatedAt: 800 },
    },
    updatedAt: 700,
  };
  remote.resume = {
    lastTab: 'guide',
    practiceKey: '144863:0',
    practiceFilters: null,
    sheetPage: 0,
    updatedAt: 400,
  };

  const merged = mergeState(local, remote);
  assert.equal(merged.reading.lastChapterId, 'ch4-cbam-pricing');
  assert.equal(merged.reading.lastSectionId, 'ch4-cbam');
  assert.equal(merged.reading.completedChapters['ch0-roadmap'].done, true);
  assert.equal(merged.reading.completedChapters['ch1-climate-cop'].done, true);
  assert.equal(merged.resume.lastTab, 'practice');
  assert.equal(merged.resume.practiceKey, '144865:8');
  assert.equal(merged.resume.sheetPage, 2);
});
