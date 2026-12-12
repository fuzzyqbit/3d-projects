// Words for the Defenders HUD, kept apart from the DOM so they can be tested.
import { organById } from '../core/defenders/organs.js';

/** "Wave 2 / 5", "Boss wave" for the last, "Get ready" before the first. `wave` is the arena's 0-based wave (-1 before the first). */
export function waveLabel(wave, count, boss) {
  if (wave < 0) return 'Get ready';
  if (boss) return 'Boss wave';
  return `Wave ${Math.min(count, wave + 1)} / ${count}`;
}

/** The share of health left, 0..1. */
export function hpFraction(hp, maxHp) {
  if (!(maxHp > 0) || !Number.isFinite(hp)) return 0;
  return Math.min(1, Math.max(0, hp / maxHp));
}

const BUTTONS = [{ id: 'retry', label: 'Try again' }, { id: 'hub', label: 'Back to the hub' }];

/** The win or lose card for the arena's end state ('won' | 'lost'), or null while still playing. */
export function resultCard(status, { score = 0, wave = 0, waveCount = 1, organ = 'stomach' } = {}) {
  if (status === 'won') {
    const o = organById(organ) ?? organById('stomach');
    return { title: o.winTitle, text: o.winText.replace('{score}', String(score)), buttons: BUTTONS };
  }
  if (status === 'lost') {
    return {
      title: 'Overwhelmed',
      text: `The germs got the better of you in wave ${Math.min(waveCount, wave + 1)} of ${waveCount}. Score ${score}. Dash out of danger, slam to weaken germs, then engulf the weak ones to heal.`,
      buttons: BUTTONS,
    };
  }
  return null;
}
