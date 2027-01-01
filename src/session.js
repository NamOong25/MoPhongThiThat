let storageKey = 'toeic-phong-thi:v2:anonymous';
let memory = { active: null, history: [] };
let cachedValue;
export let storageAvailable = true;

export function useUserStore(username, revision = '') {
  storageKey = `toeic-phong-thi:v2:${username ?? 'anonymous'}${revision ? ':' + revision : ''}`;
  memory = { active: null, history: [] };
  cachedValue = undefined;
  return readStore();
}

export function readStore() {
  if (!storageAvailable) return memory;
  try {
    const value = localStorage.getItem(storageKey);
    if (value !== cachedValue) {
      const saved = JSON.parse(value || 'null');
      memory = saved && Array.isArray(saved.history) ? saved : { active: null, history: [] };
      cachedValue = value;
    }
  } catch {
    storageAvailable = false;
  }
  return memory;
}

export function writeStore(store) {
  memory = store;
  if (storageAvailable) {
    try {
      const value = JSON.stringify(store);
      localStorage.setItem(storageKey, value);
      cachedValue = value;
    } catch {
      storageAvailable = false;
    }
  }
  return store;
}

export function newAttempt(exam, candidate, now = Date.now()) {
  return {
    id: crypto.randomUUID(), examId: exam.id, title: exam.title, candidate,
    startedAt: now, phase: 'listening', deadline: now + exam.listeningSeconds * 1000,
    listeningPosition: 1, readingPosition: 0, answers: {}, marked: {},
  };
}

export async function reserveExam(username, revision = '') {
  if (!navigator.locks) return () => {};
  return new Promise((resolve, reject) => {
    navigator.locks.request(`toeic-phong-thi:exam:${username}${revision ? ':' + revision : ''}`, { ifAvailable: true }, (lock) => {
      if (!lock) return resolve(null);
      return new Promise((release) => resolve(release));
    }).catch(reject);
  });
}

export function beginReading(attempt, exam, at) {
  return { ...attempt, phase: 'reading', deadline: at + exam.readingSeconds * 1000 };
}

export function finishAttempt(store, exam, at, reason) {
  const { active: attempt } = store;
  const summarize = (questions) => ({
    total: questions.length,
    answered: questions.filter(({ id }) => attempt.answers[id] !== undefined).length,
    correct: questions.filter(({ id, correct }) => attempt.answers[id] === correct).length,
  });
  const result = {
    id: attempt.id, examId: attempt.examId, title: attempt.title, candidate: attempt.candidate,
    mode: exam.mode, startedAt: attempt.startedAt, endedAt: at, reason,
    ...(attempt.ticket ? { ticket: attempt.ticket } : {}),
    listening: summarize(exam.listeningQuestions), reading: summarize(exam.readingQuestions),
    questions: [...exam.listeningQuestions, ...exam.readingQuestions].map((question) => ({
      ...question,
      selected: attempt.answers[question.id] ?? null,
    })),
  };
  return { active: null, history: [result, ...store.history.filter(({ id }) => id !== result.id)] };
}

export function advanceTime(store, exam, now) {
  const { active: attempt } = store;
  // Listening follows media playback and may transition only on audio end.
  // The Reading deadline is an independent wall-clock limit.
  if (!attempt || !exam || attempt.phase !== 'reading' || now < attempt.deadline) return store;
  return finishAttempt(store, exam, attempt.deadline, 'timeout');
}

export function groupAt(groups, elapsed) {
  return groups.findLast((group) => group.start <= elapsed && (group.end === undefined || elapsed < group.end)) ?? null;
}

// For timed recordings, the next group stays hidden during directions/page turns.
export function listeningPartAt(groups, elapsed) {
  return groupAt(groups, elapsed)?.part ?? groups.find((group) => group.start > elapsed)?.part ?? groups.at(-1)?.part ?? 1;
}

// Approximation only: official ETS scaled scores depend on the individual form.
// Keep raw scores unchanged so that saved history remains compatible.
export function estimatedSectionScore(section) {
  if (!section || section.total !== 100) return null;
  const correct = Math.max(0, Math.min(100, section.correct));
  return Math.round((5 + 490 * correct / 100) / 5) * 5;
}

export function clockText(seconds) {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds % 60).padStart(2, '0')}`;
}
