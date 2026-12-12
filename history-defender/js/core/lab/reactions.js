// Chemical changes come only from the rules in the data, matched in a fixed order:
// exception, specific pair, family, process, then a known "nothing happens".
// If nothing matches, the lab does not guess.
import { molesOf, gramsOf, stateAt } from './physics.js';

const TIERS = ['exception', 'pair', 'family', 'process', 'inert'];
const TINY = 1e-9;

function holds(rule, vessel, ctx) {
  const w = rule.when ?? {};
  if (w.minTemp != null && vessel.temp < w.minTemp) return false;
  if (w.maxTemp != null && vessel.temp > w.maxTemp) return false;
  if (w.minAtm != null && vessel.atm < w.minAtm) return false;
  if (w.maxAtm != null && vessel.atm > w.maxAtm) return false;
  if (w.withAir != null && Boolean(vessel.air) !== w.withAir) return false;
  if (w.tool != null && !(ctx.tools ?? []).includes(w.tool)) return false;
  return true;
}

// What a trigger acts on: a flame, splint or spark meets only the gas in a vessel; everything else meets it all.
function presentFor(data, vessel, trigger) {
  const here = vessel.contents.filter(c => c.grams > TINY);
  const gases = here.filter(c => stateAt(data.substances[c.id], vessel.temp) === 'gas');
  if (trigger === 'splint' || trigger === 'spark') return new Set(gases.map(c => c.id));
  if (trigger === 'flame' && gases.length) return new Set(gases.map(c => c.id));   // with no gas, the flame meets what is there
  return new Set(here.map(c => c.id));
}

// A rule speaks for a vessel only if it accounts for everything the trigger meets there:
// its inputs, its products, and anything it says may sit alongside, untouched.
function covers(rule, present) {
  const known = new Set([...rule.inputs, ...Object.keys(rule.produces ?? {}), ...(rule.alongside ?? [])]);
  return [...present].every(id => known.has(id));
}

function inState(data, rule, vessel) {
  return Object.entries(rule.states ?? {}).every(([id, s]) => {
    const c = vessel.contents.find(x => x.id === id);
    return c && stateAt(data.substances[id], vessel.temp) === s;
  });
}

function matching(data, vessel, trigger, ctx) {
  const present = presentFor(data, vessel, trigger);
  return data.rules
    .filter(r => r.trigger === trigger && r.inputs.every(id => present.has(id)) && covers(r, present))
    .filter(r => !ctx.added || r.inputs.includes(ctx.added))
    .filter(r => holds(r, vessel, ctx) && inState(data, r, vessel))
    .sort((a, b) => TIERS.indexOf(a.tier) - TIERS.indexOf(b.tier));
}

// What happens in this vessel for this trigger. ctx.added narrows a 'mix' to rules about the newcomer.
// Returns { outcome: 'reaction' | 'nothing' | 'wontGuess', rule?, contents, fromAir }.
export function react(data, vessel, trigger, ctx = {}) {
  const found = matching(data, vessel, trigger, ctx);
  const rule = found[0];
  // Two rules of the same tier both fitting is a tie the data does not settle.
  if (found.length > 1 && found[1].tier === rule.tier) return { outcome: 'wontGuess', contents: vessel.contents, fromAir: 0 };
  if (!rule) return { outcome: 'wontGuess', contents: vessel.contents, fromAir: 0 };
  if (rule.tier === 'inert') return { outcome: 'nothing', rule, contents: vessel.contents, fromAir: 0 };

  const have = id => vessel.contents.find(c => c.id === id)?.grams ?? 0;
  const consumed = Object.entries(rule.consumes ?? {});
  // The reaction runs until the scarcest ingredient is used up.
  let units = consumed.length ? Math.min(...consumed.map(([id, n]) => molesOf(data.substances[id], have(id)) / n)) : 0;
  // A limit caps how much of a substance one action can use (a slow change, run for as long as the scientist ran it).
  for (const [id, grams] of Object.entries(rule.limit ?? {})) units = Math.min(units, molesOf(data.substances[id], grams) / rule.consumes[id]);
  const grams = new Map(vessel.contents.map(c => [c.id, c.grams]));
  for (const [id, n] of consumed) grams.set(id, have(id) - gramsOf(data.substances[id], units * n));
  for (const [id, n] of Object.entries(rule.produces ?? {})) grams.set(id, (grams.get(id) ?? 0) + gramsOf(data.substances[id], units * n));
  let fromAir = 0;
  for (const [id, n] of Object.entries(rule.fromAir ?? {})) fromAir += gramsOf(data.substances[id], units * n);
  const contents = [...grams].filter(([, g]) => g > TINY).map(([id, g]) => ({ id, grams: g }));
  return { outcome: 'reaction', rule, contents, fromAir };
}

// Two rules of the same tier that would both claim the same vessel are a mistake in the data.
export function findRuleTies(data) {
  const seen = new Map(), ties = [];
  for (const r of data.rules) {
    const key = JSON.stringify([r.tier, r.trigger, [...r.inputs].sort(), Object.entries(r.when ?? {}).sort()]);
    if (seen.has(key)) ties.push(`rules ${seen.get(key)} and ${r.id} both match the same things`);
    else seen.set(key, r.id);
  }
  return ties;
}
