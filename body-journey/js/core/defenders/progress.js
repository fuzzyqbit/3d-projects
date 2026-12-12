// What the player has done in Body Defenders, kept in the browser (localStorage) so the organ picker remembers it:
// which organs have been cleared, the best score in each, and so which are unlocked. The stomach is always open; an organ
// opens when the one before it (its `unlockedBy`) has been cleared. Following Boarding Party's save.js: every call takes the
// storage as an argument (so tests pass a fake), a missing, broken or refused storage means "nothing saved", and nothing throws.
import { ORGANS, organById } from './organs.js';

const KEY = 'body-journey.defenders';

export const emptyProgress = () => ({ cleared: {} });

/** localStorage, or null where the browser refuses it. */
export function browserStorage() {
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

/** The saved progress: {cleared: {organId: {wins, best}}}. Anything unreadable or odd is dropped. */
export function loadProgress(storage) {
  const out = emptyProgress();
  try {
    const raw = storage?.getItem(KEY);
    if (!raw) return out;
    const p = JSON.parse(raw);
    for (const o of ORGANS) {
      const c = p?.cleared?.[o.id];
      if (c && Number.isInteger(c.wins) && c.wins > 0) out.cleared[o.id] = { wins: c.wins, best: Number.isFinite(c.best) && c.best > 0 ? Math.floor(c.best) : 0 };
    }
  } catch { /* a broken save is as good as none */ }
  return out;
}

export function saveProgress(storage, progress) {
  try { storage?.setItem(KEY, JSON.stringify({ cleared: progress.cleared })); } catch { /* private browsing: nothing kept */ }
}

export function clearProgress(storage) {
  try { storage?.removeItem(KEY); } catch { /* nothing to clear */ }
}

/** A new progress with a win in `organId` (score `score`) added. Does not touch the storage. */
export function recordWin(progress, organId, score = 0) {
  if (!organById(organId)) return progress;
  const prev = progress.cleared[organId] ?? { wins: 0, best: 0 };
  const best = Math.max(prev.best, Number.isFinite(score) ? Math.floor(score) : 0);
  return { ...progress, cleared: { ...progress.cleared, [organId]: { wins: prev.wins + 1, best } } };
}

/** Whether the organ can be played: ready, and (unless `all`, the ?unlock override) the organ before it has been cleared. */
export function isUnlocked(progress, organId, { all = false } = {}) {
  const o = organById(organId);
  if (!o || !o.ready) return false;
  return all || o.unlockedBy === null || !!progress.cleared[o.unlockedBy];
}

/** The picker's cards: every organ with whether it is ready, locked, how it was done, and what unlocks it. */
export function organCards(progress, { all = false } = {}) {
  return ORGANS.map((o) => ({
    ...o, locked: o.ready && !isUnlocked(progress, o.id, { all }), cleared: progress.cleared[o.id]?.wins ?? 0, best: progress.cleared[o.id]?.best ?? 0,
    lockText: o.ready && o.unlockedBy && !isUnlocked(progress, o.id, { all }) ? `Clear ${organById(o.unlockedBy).title.replace(/^The /, 'the ')} first` : '',
  }));
}
