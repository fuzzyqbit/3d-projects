// Per-topic score persistence in localStorage.

const KEY = "mathHelperProgress";
export const MASTERY = 80;

function load() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function save(data) {
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch {}
}

export function recordAttempt(topicName, score, total, difficulty) {
  const data = load();
  const rec = data[topicName] || {
    attempts: [], bestPct: 0, currentStreak: 0, totalProblems: 0,
  };
  const pct = total ? Math.round(100 * score / total) : 0;
  rec.attempts.push({
    date: new Date().toISOString().slice(0, 10),
    score, total, pct, difficulty,
  });
  rec.attempts = rec.attempts.slice(-30);
  rec.bestPct = Math.max(rec.bestPct || 0, pct);
  rec.currentStreak = pct >= MASTERY ? (rec.currentStreak || 0) + 1 : 0;
  rec.totalProblems = (rec.totalProblems || 0) + total;
  data[topicName] = rec;
  save(data);
}

export function getSummary(topicName) {
  return load()[topicName] || null;
}

export function isMastered(topicName) {
  const s = getSummary(topicName);
  return s && s.bestPct >= MASTERY;
}
