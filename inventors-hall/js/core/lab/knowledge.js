// What the player's world knows so far. The lab shows truthfully what you would see,
// but never names a substance before its discovery has been made.
import { stateAt } from './physics.js';

export function isKnown(substance, known) {
  return substance.knownFrom === '1660' || known.includes(substance.knownFrom);
}

// "spelter (zinc)" for something known; "a gas nobody has named yet" for something that is not.
export function displayName(data, id, known, state) {
  const s = data.substances[id];
  if (isKnown(s, known)) return s.oldNames.length ? `${s.oldNames[0]} (${s.name})` : s.name;
  const what = state ?? (s.group === 'gas' ? 'gas' : 'substance');
  return `a ${what} nobody has named yet`;
}

// The short form used inside a sentence about one substance: "the oxygen", "the liquid oxygen".
export function theName(data, id, known, state, prefix = '') {
  const s = data.substances[id];
  if (!isKnown(s, known)) return displayName(data, id, known, state);
  return `the ${prefix ? prefix + ' ' : ''}${s.name}`;
}

const GROUPS = ['gas', 'metal', 'acid', 'salt', 'other'];

// What may be taken from the shelf: every known substance, grouped, and the tools on hand.
export function shelf(data, known, tools) {
  const substances = Object.values(data.substances).filter(s => isKnown(s, known) && !s.offShelf)   // some salts only ever appear as products
    .sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group)).map(s => s.id);
  return { substances, tools: tools.filter(id => Object.hasOwn(data.tools, id)) };
}

export function fmtTemp(t) {
  const v = Math.abs(t).toFixed(1);
  return `${t < 0 && Number(v) !== 0 ? '−' : ''}${v} °C`;
}

export function fmtGrams(g) {
  return `${g >= 0.01 ? Number(g.toFixed(2)) : Number(g.toPrecision(2))} g`;
}

// Litres to two figures: 0.27, 1.4, 12.
export function fmtLitres(l) {
  return String(Number(l.toPrecision(2)));
}

export function joinList(items) {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
}

// One plain sentence per vessel that holds something, for the screen and for screen readers.
export function describe(data, bench) {
  const lines = [];
  for (const [name, v] of Object.entries(bench.vessels)) {
    if (!v.contents.length) continue;
    const items = v.contents.map(c => {
      const s = data.substances[c.id], state = stateAt(s, v.temp);
      const name = displayName(data, c.id, bench.known, state);
      return `${fmtGrams(c.grams)} of ${name}${isKnown(s, bench.known) ? `, ${state === 'gas' ? 'a gas' : state}` : ''}`;
    });
    lines.push(`The ${name} holds ${joinList(items)}, at ${fmtTemp(v.temp)}.`);
  }
  return lines.length ? lines.join(' ') : 'The bench is empty.';
}
