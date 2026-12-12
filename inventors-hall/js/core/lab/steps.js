// Steps cards: the real scientist's steps, pinned beside the bench. The card watches what
// happens on the bench and ticks a step when its check holds. Ticks never come off.
import { newBench, act, gasVolume } from './bench.js';
import { stateAt } from './physics.js';
import { displayName, fmtTemp, fmtLitres } from './knowledge.js';

function holds(data, check, run) {
  const v = check.vessel ? run.bench.vessels[check.vessel] : null;
  switch (check.type) {
    case 'has': {
      const c = v.contents.find(x => x.id === check.substance);
      if (!c || c.grams < (check.minGrams ?? 0)) return false;
      return !check.state || stateAt(data.substances[c.id], v.temp) === check.state;
    }
    case 'tempAtMost': return v.temp <= check.temp;
    case 'tempAtLeast': return v.temp >= check.temp;
    case 'atmAtLeast': return v.atm >= check.atm;
    case 'gasAtMost': return gasVolume(data, v) <= check.litres;
    // A cue with "after" counts only when it is seen again after the other cue first appeared.
    case 'cue': return check.after ? run.seen.indexOf(check.after) >= 0 && run.seen.lastIndexOf(check.cue) > run.seen.indexOf(check.after) : run.seen.includes(check.cue);
    case 'all': return check.checks.every(c => holds(data, c, run));
    default: return false;
  }
}

function tick(data, card, run) {
  return card.steps.map((step, i) => run.ticked[i] || holds(data, step.check, run));
}

// A fresh run of a card: the scientist's tools and shelf, and only what was known before the discovery.
export function startCard(data, card) {
  let bench = newBench({ known: card.known, tools: card.tools, year: card.year });
  if (card.jarOver) bench.vessels.jar.over = card.jarOver;
  for (const action of card.setup ?? []) bench = act(data, bench, action).bench;
  bench.history = [];
  const run = { bench, seen: [], ticked: card.steps.map(() => false), finished: false };
  return { ...run, ticked: tick(data, card, run) };
}

// Do one thing on the card's bench. Returns the new run, what was seen, and whether this finished the card.
export function advance(data, card, run, action) {
  const { bench, events } = act(data, run.bench, action);
  // Each bright line seen through a spectroscope counts as a sighting of its own, like "line:587.56".
  const seen = [...run.seen, ...events.flatMap(e => [e.cue, ...(e.lines ?? []).map(nm => `line:${nm.toFixed(2)}`)]).filter(Boolean)];
  let next = { ...run, bench, seen };
  next.ticked = tick(data, card, next);
  const justFinished = !run.finished && next.ticked.every(Boolean);
  if (justFinished) {
    // The discovery is made: from now on its substances have their names.
    next = { ...next, finished: true, bench: { ...bench, known: [...new Set([...bench.known, card.entry])] } };
  }
  return { run: next, events, justFinished };
}

function reason(data, check, run) {
  if (holds(data, check, run)) return '';
  const v = check.vessel ? run.bench.vessels[check.vessel] : null;
  switch (check.type) {
    case 'has': {
      const name = displayName(data, check.substance, run.bench.known, check.state);
      // Something not yet named reads better as "what you are making" than by its placeholder.
      if (name.startsWith('a ')) return `The ${check.vessel} does not hold what you are making yet.`;
      return check.state ? `The ${check.vessel} does not hold ${name} as a ${check.state} yet.` : `There is no ${name} in the ${check.vessel} yet.`;
    }
    case 'tempAtMost': return `The ${check.vessel} is at ${fmtTemp(v.temp)}. It needs to be at ${fmtTemp(check.temp)} or colder.`;
    case 'tempAtLeast': return `The ${check.vessel} is at ${fmtTemp(v.temp)}. It needs to be at ${fmtTemp(check.temp)} or warmer.`;
    case 'gasAtMost': return `The ${check.vessel} still holds ${fmtLitres(gasVolume(data, v))} litres of gas.`;
    case 'all': return check.checks.map(c => reason(data, c, run)).filter(Boolean).join(' ');
    case 'atmAtLeast': return `The gas in the ${check.vessel} is at ${v.atm} atmosphere${v.atm === 1 ? '' : 's'}. It needs ${check.atm} atmospheres.`;
    default: return '';
  }
}

// Why a step has not been ticked yet, in plain words. Empty when it is already done.
export function whyNot(data, card, run, stepIndex) {
  if (run.ticked[stepIndex]) return '';
  const step = card.steps[stepIndex];
  const reasons = [...(step.needs ?? []), step.check].map(c => reason(data, c, run)).filter(Boolean);
  return reasons.length ? reasons.join(' ') : step.hint;
}

export function hintFor(card, stepIndex) {
  return card.steps[stepIndex].hint;
}
