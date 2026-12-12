// The lab bench. One entry point, act(): a bench and an action in, a new bench and
// what the player sees out. Nothing here touches the page, the clock or chance.
// Every outcome the player reads comes from a rule in the data, a plain fact about
// the bench itself ("the jar is empty"), or the line that the lab won't guess.
import { stateAt, gasLitres, molesOf, gramsOf } from './physics.js';
import { limitsFor } from './limits.js';
import { react } from './reactions.js';
import { displayName, theName, fmtTemp, fmtGrams, fmtLitres, joinList } from './knowledge.js';

export const WONT_GUESS = "Nobody has written down what happens here, so the lab won't guess.";
const HISTORY = 50;
const SEALED = ['chamber'];   // the only vessel that can be squeezed or pumped

// short: moles of gas used up inside a sealed vessel, which outside air rushes in to replace when it is opened.
const vessel = (kind, extra = {}) => ({ kind, contents: [], temp: 20, atm: 1, sealed: false, over: null, air: true, short: 0, ...extra });

export function newBench({ known = [], tools = [], year = null } = {}) {
  return {
    known: [...known], tools: [...tools], year,
    vessels: {
      flask: vessel('flask'),
      jar: vessel('jar', { over: 'water', air: false }),   // starts full of water, so what it catches is pure
      retort: vessel('retort'),
      chamber: vessel('chamber', { air: false, sealed: true }),
    },
    settings: {},
    history: [],
  };
}

export function massOf(bench) {
  return Object.values(bench.vessels).reduce((sum, v) => sum + v.contents.reduce((s, c) => s + c.grams, 0), 0);
}

// One step back. What has been discovered stays discovered.
export function undo(bench) {
  if (!bench.history.length) return bench;
  return { ...bench.history.at(-1), known: [...bench.known], history: bench.history.slice(0, -1) };
}

const refused = (bench, text) => ({ bench, events: [{ kind: 'refused', text }] });
const nothing = (bench, text) => ({ bench, events: [{ kind: 'nothing', text }] });
const wontGuess = bench => ({ bench, events: [{ kind: 'wontGuess', text: WONT_GUESS }] });
const isVessel = (bench, name) => typeof name === 'string' && Object.hasOwn(bench.vessels, name);

// A copy to work on, with the old bench remembered for undo.
function fork(bench) {
  const prev = { ...bench, history: [] };
  const next = structuredClone(prev);
  next.history = [...bench.history, prev].slice(-HISTORY);
  return next;
}

function gasesIn(data, v) {
  return v.contents.filter(c => stateAt(data.substances[c.id], v.temp) === 'gas');
}

// Litres of all the gas in a vessel, at its temperature and pressure (Boyle's and Charles's laws).
export function gasVolume(data, v) {
  return gasesIn(data, v).reduce((sum, c) => sum + gasLitres(data.substances[c.id], c.grams, v.temp, v.atm), 0);
}

const gasMoles = (data, v, contents) => contents
  .filter(c => stateAt(data.substances[c.id], v.temp) === 'gas')
  .reduce((sum, c) => sum + molesOf(data.substances[c.id], c.grams), 0);

// Fill a rule's sentence: {hydrogen} becomes its name, or "a gas nobody has named yet".
function fill(data, bench, v, text) {
  return text.replace(/\{([a-z-]+)\}/g, (_, id) => displayName(data, id, bench.known, stateAt(data.substances[id], v.temp)));
}

// Turn the outcome of react() into the event the player reads, and put the new contents in the vessel.
function settle(data, bench, v, result) {
  if (result.outcome === 'wontGuess') return { kind: 'wontGuess', text: WONT_GUESS };
  const rule = result.rule;
  if (v.sealed) v.short = Math.max(0, (v.short ?? 0) + gasMoles(data, v, v.contents) - gasMoles(data, v, result.contents));
  v.contents = result.contents;
  if (rule.setTemp != null) v.temp = rule.setTemp;
  const event = { kind: result.outcome, text: fill(data, bench, v, rule.seen), rule: rule.id };
  if (rule.cue) event.cue = rule.cue;
  if (rule.safety) event.safety = rule.safety;
  if (result.fromAir) event.fromAir = result.fromAir;
  const unknown = Object.keys(rule.produces ?? {}).find(id => !bench.known.includes(data.substances[id].knownFrom) && data.substances[id].knownFrom !== '1660');
  if (unknown) event.note = { substance: unknown, text: event.text };
  return event;
}

// The range of temperatures the lab has facts for, for everything in a vessel.
function vouched(data, v, extra = []) {
  let min = -Infinity, max = Infinity, low = null, high = null;
  for (const id of [...v.contents.map(c => c.id), ...extra]) {
    const r = data.substances[id].vouch;
    if (r.min > min) { min = r.min; low = id; }
    if (r.max < max) { max = r.max; high = id; }
  }
  return { min, max, low, high };
}

// Every change of state between two temperatures, in the order it is passed.
// A substance exactly at a change point is on the colder side.
function crossings(data, bench, v, from, to) {
  const found = [];
  for (const c of v.contents) {
    const s = data.substances[c.id];
    for (const point of [s.sublime, s.boil, s.melt]) {
      if (point == null || (from <= point) === (to <= point)) continue;
      const warm = stateAt(s, point + 1e-6), cold = stateAt(s, point);
      if (warm !== cold) found.push(from > to ? { id: c.id, from: warm, to: cold, point } : { id: c.id, from: cold, to: warm, point });
    }
  }
  found.sort((a, b) => (from > to ? b.point - a.point : a.point - b.point));
  return found.map(x => changeLine(data, bench, x.id, x.from, x.to, x.point));
}

// The sentence for one substance passing one of its change points.
function changeLine(data, bench, id, from, to, point) {
  const s = data.substances[id], at = fmtTemp(point);
  const plain = theName(data, id, bench.known, from);
  if (from === 'gas' && to === 'liquid') return { kind: 'change', text: `${at}: ${plain} turns into ${s.look.liquid}.`, cue: 'frost' };
  if (from === 'liquid' && to === 'solid') return { kind: 'change', text: `${at}: ${plain} freezes into ${s.look.solid}.`, cue: 'frost' };
  if (from === 'gas' && to === 'solid') return { kind: 'change', text: `${at}: ${plain} turns straight into ${s.look.solid}.`, cue: 'frost' };
  if (from === 'solid' && to === 'liquid') return { kind: 'change', text: `${at}: ${plain} melts.` };
  if (from === 'liquid' && to === 'gas') return { kind: 'change', text: `${at}: ${theName(data, id, bench.known, from, 'liquid')} boils away.` };
  return { kind: 'change', text: `${at}: ${theName(data, id, bench.known, from, 'solid')} turns straight back into a gas.` };
}

// After anything changes in a vessel, heat may act on what is there now.
function heatAfter(data, bench, v, events) {
  const r = react(data, v, 'heat', { tools: bench.tools });
  if (r.outcome === 'reaction') events.push(settle(data, bench, v, r));
  // No rule for the mixture, but one part alone would change here: say so rather than stay silent.
  else if (r.outcome === 'wontGuess' && v.contents.length > 1
    && v.contents.some(c => react(data, { ...v, contents: [c] }, 'heat', { tools: bench.tools }).outcome === 'reaction')) {
    events.push({ kind: 'wontGuess', text: WONT_GUESS });
  }
}

function add(data, bench, { vessel: name, substance, grams }) {
  if (!isVessel(bench, name)) return refused(bench, 'There is no such vessel on the bench.');
  if (typeof substance !== 'string' || !Object.hasOwn(data.substances, substance)) return refused(bench, 'That is not on the shelf.');
  if (typeof grams !== 'number' || !Number.isFinite(grams) || grams < 0.1 || grams > 1000) return refused(bench, 'Choose an amount between 0.1 and 1,000 grams.');
  const v0 = bench.vessels[name], s = data.substances[substance];
  if (v0.temp < s.vouch.min || v0.temp > s.vouch.max) {
    return { bench, events: [{ kind: 'limit', text: `The lab has no facts for ${displayName(data, substance, bench.known)} at ${fmtTemp(v0.temp)}, so it won't put it in. Bring the ${name} back toward room temperature first.` }] };
  }
  if (v0.atm !== 1) return refused(bench, `Let the pressure out of the ${name} before putting anything else in.`);
  if (v0.over === 'water' && s.dissolvesInWater && stateAt(s, v0.temp) === 'gas') return nothing(bench, dissolves(data, bench, substance));
  const next = fork(bench), v = next.vessels[name];
  const already = v.contents.some(c => c.id === substance);
  const entry = v.contents.find(c => c.id === substance);
  if (entry) entry.grams += grams; else v.contents.push({ id: substance, grams });
  const state = stateAt(s, v.temp);
  if (v.sealed && state === 'gas') v.short = Math.max(0, (v.short ?? 0) - molesOf(s, grams));
  const name1 = displayName(data, substance, next.known, state);
  const events = [];
  if (v.contents.length === 1) {
    events.push({ kind: 'change', text: `You put ${fmtGrams(grams)} of ${name1} in the ${name}.` });
  } else {
    let r = react(data, v, 'mix', { added: substance, tools: next.tools });
    if (r.outcome === 'wontGuess') {
      const heated = react(data, v, 'heat', { tools: next.tools });
      if (heated.outcome === 'reaction') r = heated;
    }
    if (r.outcome === 'wontGuess' && already) events.push({ kind: 'change', text: `You add ${fmtGrams(grams)} more of ${name1} to the ${name}.` });
    else events.push(settle(data, next, v, r));
  }
  if (v.temp !== 20 && stateAt(s, v.temp) !== stateAt(s, 20) && events[0].kind !== 'wontGuess') {
    events.push({ kind: 'change', text: `At ${fmtTemp(v.temp)}, ${theName(data, substance, next.known, state)} is ${state === 'gas' ? s.look.gas : s.look[state]}.` });
  }
  if (events[0].kind !== 'wontGuess') heatAfter(data, next, v, events);
  return { bench: next, events };
}

function setTemp(data, bench, { vessel: name, temp }) {
  if (!isVessel(bench, name)) return refused(bench, 'There is no such vessel on the bench.');
  if (typeof temp !== 'number' || !Number.isFinite(temp)) return refused(bench, 'Choose a temperature.');
  const v0 = bench.vessels[name], old = v0.temp;
  if (v0.atm !== 1 && v0.contents.length) {
    return refused(bench, `Let the pressure out of the ${name} first. The lab only knows when things melt and boil at ordinary pressure.`);
  }
  const limits = limitsFor(data, bench.tools);
  const range = vouched(data, v0);
  // A vessel already outside what the lab vouches for (after a rule set its temperature) may move back, not further.
  const lo = Math.max(limits.coldest, Math.min(range.min, old)), hi = Math.min(limits.hottest, Math.max(range.max, old));
  const target = Math.min(hi, Math.max(lo, temp));
  const next = fork(bench), v = next.vessels[name];
  const events = crossings(data, next, v, old, target);
  v.temp = target;
  heatAfter(data, next, v, events);
  if (target !== temp) {
    if (temp < target && target === range.min && range.min > limits.coldest) {
      events.push({ kind: 'limit', text: `The lab has no facts for ${displayName(data, range.low, next.known)} below ${fmtTemp(range.min)}, so it stops there.` });
    } else if (temp > target && target === range.max && range.max < limits.hottest) {
      events.push({ kind: 'limit', text: `The lab has no facts for ${displayName(data, range.high, next.known)} above ${fmtTemp(range.max)}, so it stops there.` });
    } else if (temp < target) {
      if (limits.coldest >= 20) events.push({ kind: 'limit', text: 'You have nothing here that can cool things.' });
      else {
        const still = gasesIn(data, v).map(c => theName(data, c.id, next.known, 'gas'));
        const tail = still.length ? ` At that temperature, ${joinList(still)} ${still.length > 1 ? 'stay gases' : 'stays a gas'}.` : '';
        events.push({ kind: 'limit', text: `Your coldest tool reaches ${fmtTemp(limits.coldest)}.${tail}` });
      }
    } else {
      events.push({ kind: 'limit', text: limits.hottest > 20 ? `Your hottest tool reaches about ${limits.hottest.toLocaleString('en-US')} °C.` : 'You have nothing here that can heat things.' });
    }
  }
  if (!events.length) events.push({ kind: 'change', text: `The ${name} is at ${fmtTemp(target)}.` });
  return { bench: next, events };
}

function collect(data, bench, { from, into }) {
  if (!isVessel(bench, from) || into !== 'jar' || from === into) return refused(bench, 'Gases are collected from another vessel into the jar.');
  // Only what is still a gas at the jar's temperature arrives: a hot vapour turns back to liquid on the way.
  // Some vapours are caught under the water on purpose, and set there (Brand's phosphorus).
  const jarTemp = bench.vessels.jar.temp;
  const stays = c => stateAt(data.substances[c.id], jarTemp) === 'gas';
  const overWater = bench.vessels.jar.over === 'water';
  const lost = c => overWater && data.substances[c.id].dissolvesInWater;
  const moving = gasesIn(data, bench.vessels[from]).filter(c => stays(c) || data.substances[c.id].catchUnderWater);
  if (!moving.length) return nothing(bench, 'There is no gas to collect.');
  const next = fork(bench), src = next.vessels[from], jar = next.vessels.jar;
  if (src.sealed) src.short = (src.short ?? 0) + gasMoles(data, src, moving);
  const gone = moving.filter(lost);
  const gases = moving.filter(c => stays(c) && !lost(c)), caught = moving.filter(c => !stays(c) && !lost(c));
  for (const g of [...gases, ...caught]) {
    const entry = jar.contents.find(c => c.id === g.id);
    if (entry) entry.grams += g.grams; else jar.contents.push({ id: g.id, grams: g.grams });
  }
  src.contents = src.contents.filter(c => !moving.some(g => g.id === c.id));
  const lines = [];
  if (gases.length) {
    const litres = gases.reduce((sum, c) => sum + gasLitres(data.substances[c.id], c.grams, jarTemp, 1), 0);
    lines.push(`You collect ${joinList(gases.map(c => displayName(data, c.id, next.known, 'gas')))} in the jar, over ${jar.over}: about ${fmtLitres(litres)} litres.`);
  }
  for (const c of caught) {
    const s = data.substances[c.id], state = stateAt(s, jarTemp);
    lines.push(`You lead ${displayName(data, c.id, next.known, 'gas')} into the jar. It sets under the ${jar.over} as ${s.look[state]}.`);
  }
  for (const c of gone) lines.push(dissolves(data, next, c.id));
  const events = [{ kind: 'change', text: lines.join(' '), cue: 'bubbles' }];
  // What arrives meets what the jar already holds.
  for (const g of gases) {
    if (jar.contents.length < 2 || !jar.contents.some(c => c.id === g.id)) continue;
    const r = react(data, jar, 'mix', { added: g.id, tools: next.tools });
    if (r.outcome === 'reaction') events.push(settle(data, next, jar, r));
  }
  return { bench: next, events };
}

function dissolves(data, bench, id) {
  return `${displayName(data, id, bench.known, 'gas')} dissolves in the water of the trough, so none of it is caught. It is caught over mercury instead.`.replace(/^./, ch => ch.toUpperCase());
}

// A flame or a glowing splint meets only the gas in a vessel.
function test(data, bench, { type, vessel: name }) {
  if (!isVessel(bench, name)) return refused(bench, 'There is no such vessel on the bench.');
  const verb = type === 'flame' ? 'light' : 'test';
  if (!bench.vessels[name].contents.length) return nothing(bench, `There is nothing in the ${name} to ${verb}.`);
  const hasGas = gasesIn(data, bench.vessels[name]).length > 0;
  if (!hasGas && type === 'splint') return nothing(bench, `There is no gas in the ${name} to ${verb}.`);
  const result = react(data, bench.vessels[name], type, { tools: bench.tools });
  if (result.outcome === 'wontGuess') return hasGas ? wontGuess(bench) : nothing(bench, `There is no gas in the ${name} to ${verb}.`);
  const next = fork(bench);
  return { bench: next, events: [settle(data, next, next.vessels[name], result)] };
}

// Squeezing is allowed only where the lab knows the gas stays a gas: above its critical
// temperature, no amount of squeezing turns a gas liquid.
function compress(data, bench, { vessel: name, atm }) {
  if (!isVessel(bench, name)) return refused(bench, 'There is no such vessel on the bench.');
  if (!SEALED.includes(name)) return nothing(bench, `The ${name} is open to the air, so it cannot be squeezed.`);
  if (typeof atm !== 'number' || !Number.isFinite(atm) || atm <= 1) return refused(bench, 'Choose a pressure above 1 atmosphere.');
  const v = bench.vessels[name];
  if (!gasesIn(data, v).length) return nothing(bench, `There is no gas in the ${name} to squeeze.`);
  const { maxAtm } = limitsFor(data, bench.tools);
  if (atm > maxAtm) {
    const text = maxAtm > 1 ? `Your strongest pump squeezes a gas to ${maxAtm} atmospheres.` : 'You have nothing here that can squeeze a gas.';
    return { bench, events: [{ kind: 'limit', text }] };
  }
  // A rule about squeezing this gas (it turns liquid, say) comes first.
  const ruled = react(data, { ...v, atm }, 'compress', { tools: bench.tools });
  if (ruled.outcome !== 'wontGuess') {
    const next = fork(bench), nv = next.vessels[name];
    nv.atm = atm;
    return { bench: next, events: [settle(data, next, nv, ruled)] };
  }
  const safe = v.contents.every(c => {
    const s = data.substances[c.id];
    return stateAt(s, v.temp) === 'gas' && s.critical != null && v.temp > s.critical;
  });
  if (!safe) return wontGuess(bench);
  const next = fork(bench), nv = next.vessels[name];
  nv.atm = atm;
  return { bench: next, events: [{ kind: 'change', text: `The gas in the ${name} is now squeezed to ${atm} atmospheres. It takes up ${fmtLitres(gasVolume(data, nv))} litres, ${share(atm)} the space it took at 1 atmosphere.` }] };
}

function share(atm) {
  const named = { 2: 'half', 3: 'a third of', 4: 'a quarter of' };
  if (named[atm]) return named[atm];
  return Number.isInteger(atm) ? `1/${atm} of` : `${(1 / atm).toFixed(2)} of`;
}

function expand(data, bench, { vessel: name }) {
  if (!isVessel(bench, name)) return refused(bench, 'There is no such vessel on the bench.');
  const v0 = bench.vessels[name];
  if (v0.atm <= 1 && v0.short > 1e-12) return letAirIn(data, bench, name);
  if (v0.atm <= 1) return nothing(bench, `Nothing in the ${name} is squeezed, so there is nothing to let out.`);
  const result = react(data, v0, 'expand', { tools: bench.tools });
  if (result.outcome === 'wontGuess') {
    // No rule, but a gas the lab knows stays a gas simply springs back (Boyle's law). Only from 0 °C up:
    // a cold, squeezed gas cools itself as it rushes out (Cailletet's mist), which needs a rule.
    const springy = v0.temp >= 0 && v0.contents.every(c => {
      const s = data.substances[c.id];
      return stateAt(s, v0.temp) === 'gas' && s.critical != null && v0.temp > s.critical;
    });
    if (!springy) return wontGuess(bench);
    const next = fork(bench), v = next.vessels[name];
    v.atm = 1;
    return { bench: next, events: [{ kind: 'change', text: `The gas springs back to fill the space it took at 1 atmosphere: ${fmtLitres(gasVolume(data, v))} litres.`, cue: 'spring' }] };
  }
  const next = fork(bench), v = next.vessels[name];
  const event = settle(data, next, v, result);
  v.atm = 1;
  return { bench: next, events: [event] };
}

// Opening a sealed vessel whose gas was used up: outside air rushes in to fill the room (Lavoisier's tin, 1774).
function letAirIn(data, bench, name) {
  const air = data.substances['common-air'], v0 = bench.vessels[name];
  if (v0.temp < air.vouch.min || v0.temp > air.vouch.max) {
    return { bench, events: [{ kind: 'limit', text: `The lab has no facts for common air at ${fmtTemp(v0.temp)}, so it won't let it in. Bring the ${name} back toward room temperature first.` }] };
  }
  const next = fork(bench), v = next.vessels[name];
  const grams = gramsOf(air, v.short);
  const entry = v.contents.find(c => c.id === 'common-air');
  if (entry) entry.grams += grams; else v.contents.push({ id: 'common-air', grams });
  v.short = 0;
  const events = [{ kind: 'change', text: `You open the ${name}. Air rushes in with a hiss to fill the space the lost gas left: ${fmtGrams(grams)} of common air.`, cue: 'hiss' }];
  // The fresh air meets what is there, as anything put in would.
  const r = react(data, v, 'mix', { added: 'common-air', tools: next.tools });
  if (r.outcome === 'reaction') events.push(settle(data, next, v, r));
  else heatAfter(data, next, v, events);
  return { bench: next, events };
}

// The balance reads what is in a vessel; the vessel itself is left out. Weighing changes nothing.
function weigh(data, bench, { vessel: name }) {
  if (!isVessel(bench, name)) return refused(bench, 'There is no such vessel on the bench.');
  if (!bench.tools.includes('balance')) return refused(bench, 'There is no balance on the bench.');
  const grams = bench.vessels[name].contents.reduce((s, c) => s + c.grams, 0);
  return { bench, events: [{ kind: 'change', text: `On the balance, what is in the ${name} weighs ${grams ? fmtGrams(grams) : '0 g'}.`, cue: 'weighed' }] };
}

function pump(data, bench, { vessel: name }) {
  if (!isVessel(bench, name)) return refused(bench, 'There is no such vessel on the bench.');
  if (!SEALED.includes(name)) return nothing(bench, `The ${name} is open to the air, so pumping does nothing.`);
  if (!bench.tools.includes('air-pump')) return nothing(bench, 'You have no air pump.');
  if (!bench.vessels[name].contents.length) return nothing(bench, `The ${name} is empty, so there is nothing to pump.`);
  const result = react(data, bench.vessels[name], 'pump', { tools: bench.tools });
  if (result.outcome === 'wontGuess') return wontGuess(bench);
  const next = fork(bench);
  return { bench: next, events: [settle(data, next, next.vessels[name], result)] };
}

// An electric spark from a Leyden jar meets the gas in a vessel, even a sealed one.
function spark(data, bench, { vessel: name }) {
  if (!isVessel(bench, name)) return refused(bench, 'There is no such vessel on the bench.');
  if (!bench.tools.includes('leyden-jar')) return refused(bench, 'There is no Leyden jar on the bench to make a spark.');
  if (!gasesIn(data, bench.vessels[name]).length) return nothing(bench, `There is no gas in the ${name} for the spark to cross.`);
  const result = react(data, bench.vessels[name], 'spark', { tools: bench.tools });
  if (result.outcome === 'wontGuess') return wontGuess(bench);
  const next = fork(bench);
  return { bench: next, events: [settle(data, next, next.vessels[name], result)] };
}

// A current from a battery meets everything in a vessel.
function current(data, bench, { vessel: name }) {
  if (!isVessel(bench, name)) return refused(bench, 'There is no such vessel on the bench.');
  if (!bench.tools.some(id => data.tools[id]?.battery)) return refused(bench, 'There is no battery on the bench.');
  if (!bench.vessels[name].contents.length) return nothing(bench, `The ${name} is empty.`);
  const result = react(data, bench.vessels[name], 'current', { tools: bench.tools });
  if (result.outcome === 'wontGuess') return wontGuess(bench);
  const next = fork(bench);
  return { bench: next, events: [settle(data, next, next.vessels[name], result)] };
}

// The apparatus table: experiments that are not bench chemistry. Each outcome is looked up in the
// data, never worked out; a combination the data does not cover gives "won't guess".
const apparatusOn = (data, bench, id) => (bench.tools.includes(id) && data.tools[id]?.controls ? data.tools[id] : null);

export function settingOf(data, bench, apparatusId, controlId) {
  const control = data.tools[apparatusId]?.controls?.find(c => c.id === controlId);
  return bench.settings?.[apparatusId]?.[controlId] ?? control?.start;
}

function set(data, bench, { apparatus: id, control: controlId, option: optionId }) {
  const app = apparatusOn(data, bench, id);
  if (!app) return refused(bench, 'There is no such apparatus on the bench.');
  const control = app.controls.find(c => c.id === controlId && !c.hidden);
  const option = control?.options.find(o => o.id === optionId);
  if (!option) return refused(bench, "You can't change that.");
  const next = fork(bench);
  next.settings = { ...next.settings, [id]: { ...next.settings?.[id], [controlId]: optionId } };
  return { bench: next, events: [{ kind: 'change', text: `${control.label}: ${option.label}.` }] };
}

function use(data, bench, { apparatus: id, use: useId }) {
  const app = apparatusOn(data, bench, id);
  if (!app) return refused(bench, 'There is no such apparatus on the bench.');
  if (!(app.uses ?? []).some(u => u.id === useId)) return refused(bench, "You can't do that with it.");
  const fits = app.outcomes
    .filter(o => o.use === useId && Object.entries(o.when ?? {}).every(([c, opt]) => settingOf(data, bench, id, c) === opt))
    .sort((a, b) => Object.keys(b.when ?? {}).length - Object.keys(a.when ?? {}).length);
  if (!fits.length) return wontGuess(bench);
  const size = o => Object.keys(o.when ?? {}).length;
  if (fits.length > 1 && size(fits[0]) === size(fits[1])) return wontGuess(bench);   // a tie the data does not settle
  const outcome = fits[0];
  const next = fork(bench);
  if (outcome.sets) next.settings = { ...next.settings, [id]: { ...next.settings?.[id], ...outcome.sets } };
  const event = { kind: 'change', text: outcome.text, cue: outcome.cue };
  if (outcome.lines) event.lines = outcome.lines;   // bright lines seen through an apparatus count as sightings too
  if (outcome.safety) event.safety = outcome.safety;
  return { bench: next, events: [event] };
}

// The spectroscope: the bright lines each substance gives, from the data. Wavelengths and colours
// only, never an element's name, so it can name nothing before its discovery.
function spectrum(data, bench, { vessel: name }) {
  if (!isVessel(bench, name)) return refused(bench, 'There is no such vessel on the bench.');
  if (!bench.tools.some(id => data.tools[id]?.spectroscope)) return refused(bench, 'There is no spectroscope on the bench.');
  const v = bench.vessels[name];
  if (!v.contents.length) return nothing(bench, `The ${name} is empty, so there is nothing to look at.`);
  if (v.contents.some(c => !data.substances[c.id].shows)) return wontGuess(bench);
  const shown = v.contents.filter(c => data.substances[c.id].shows.length);
  const ids = [...new Set(shown.flatMap(c => data.substances[c.id].shows))];
  const lines = ids.flatMap(id => data.lines[id].lines);
  if (!lines.length) return { bench, events: [{ kind: 'change', text: 'Through the spectroscope: no bright lines.', cue: 'lines', lines: [] }] };
  const spark = shown.every(c => stateAt(data.substances[c.id], v.temp) === 'gas');
  const flame = ids.length === 1 ? data.lines[ids[0]].flame : null;
  // Only salts the research gives a flame colour for are shown in the flame; anything else is lit by a spark.
  const how = spark ? 'by the light of a spark through it' : flame ? `its colour in the burner flame is ${flame}` : 'in its spark light';
  const list = joinList(lines.map(l => `${l.nm.toFixed(2)} nm (${l.colour})`));
  return { bench, events: [{ kind: 'change', text: `Through the spectroscope, ${how}: bright lines at ${list}.`, cue: 'lines', lines: lines.map(l => l.nm) }] };
}

// Mendeleev's card puzzle. The next card goes in its family's column; columns skipped in a row are left as
// gaps, places for elements nobody has found yet. The iron family takes three cards in one place.
const EMPTY_PUZZLE = { next: 0, rows: [] };
export function puzzleOf(data, bench, id) { return bench.puzzles?.[id] ?? EMPTY_PUZZLE; }

function place(data, bench, { apparatus: id, column }) {
  const puzzle = bench.tools.includes(id) ? data.tools[id]?.puzzle : null;
  if (!puzzle) return refused(bench, 'There is no such apparatus on the bench.');
  const state = puzzleOf(data, bench, id);
  const card = puzzle.cards[state.next];
  if (!card) return refused(bench, 'All the cards are laid out.');
  if (column !== card.family) return refused(bench, `${card.name} does not go in that column. It ${card.like}.`);
  const rows = state.rows.map(r => r.map(c => (Array.isArray(c) ? [...c] : c)));
  const row = rows.at(-1);
  const last = row ? row.reduce((at, c, i) => (Array.isArray(c) ? i : at), -1) : -1;
  const shared = row && column === last && puzzle.shared?.includes(column);
  let gaps = 0;
  if (shared) row[column].push(card.symbol);
  else if (row && column > last) {
    for (let i = last + 1; i < column; i++) { row[i] = 'gap'; gaps++; }
    row[column] = [card.symbol];
  } else {
    const fresh = puzzle.columns.map(() => null);
    for (let i = 0; i < column; i++) { fresh[i] = 'gap'; gaps++; }
    fresh[column] = [card.symbol];
    rows.push(fresh);
  }
  const next = fork(bench);
  next.puzzles = { ...next.puzzles, [id]: { next: state.next + 1, rows } };
  const where = `${card.name} (${card.weight.toFixed(1)}) goes in column ${puzzle.columns[column]}.`;
  if (state.next + 1 === puzzle.cards.length) return { bench: next, events: [{ kind: 'change', text: `${where} ${puzzle.done}`, cue: 'table' }] };
  if (gaps) return { bench: next, events: [{ kind: 'change', text: `${where} That leaves ${gaps === 1 ? 'an empty place' : `${gaps} empty places`}: no known element fits there.`, cue: 'gap' }] };
  if (rows.length > state.rows.length && state.rows.length) return { bench: next, events: [{ kind: 'change', text: `${where} The families come round again, so it starts a new row.`, cue: 'row' }] };
  return { bench: next, events: [{ kind: 'change', text: where, cue: 'placed' }] };
}

const ACTIONS = { place, spectrum, add, setTemp, collect, flame: test, splint: test, spark, compress, expand, pump, weigh, current, set, use };

// The one way to change a bench. Never changes the bench it is given.
export function act(data, bench, action) {
  const type = action?.type;
  if (typeof type !== 'string' || !Object.hasOwn(ACTIONS, type)) return refused(bench, "That isn't something this bench can do.");
  return ACTIONS[type](data, bench, action);
}
