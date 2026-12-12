// Port types: what a named connection point on a part is, which other types it mates with, and
// the joint the two make. snap.js snaps by this table; tools/build-content.mjs writes each port's
// `joints` from it, so the data and the hands agree.
//
// fit: 'line' axes line up either way round, 'face' faces point at each other, 'any' no axis.

export const PORT_PAIRS = [
  ['shaft', 'bearing', 'bearing', 'line'],
  ['shaft', 'hub', 'axle', 'line'],
  ['shaft', 'crank-hub', 'crank', 'line'],
  ['pivot', 'fulcrum', 'fulcrum', 'line'],
  ['pivot', 'pin', 'hinge', 'line'],
  ['rope-end', 'eye', 'rope-attach', 'any'],
  ['rope-end', 'hook', 'rope-attach', 'any'],
  ['rope-end', 'groove', 'rope-over', 'any'],
  ['hook', 'eye', 'fixed', 'any'], // a block's hook on a frame's eye hangs it (rigid: ruling, no swing)
  ['rod', 'bore', 'slider', 'line'],
  ['base', 'top', 'fixed', 'face'],
  // Added with the catalogue's numbers (parts.json `mech`): the research's sealed pipes, things
  // put into a vessel or fire, things set to rest on a support, lashings and pegged sockets.
  ['pipe', 'pipe', 'pipe', 'any'],
  ['base', 'mouth', 'place-in', 'any'],
  ['spout', 'mouth', 'pour', 'any'],
  ['base', 'seat', 'rest-on', 'face'],
  ['tie', 'tie', 'fixed', 'any'],
  ['peg', 'socket', 'fixed', 'line'],
];

// Ports that work a part in place (`operate`, `fill`, `heat-to`) need no partner.
export const SOLO = { teeth: ['mesh'], handle: ['operate'], mouth: ['fill', 'heat-to'], tread: ['operate'], valve: ['operate'], scale: ['operate'] };

/** Every port type and the joints it can make (with any partner, or on its own). */
export function jointsForType(type) {
  const out = new Set(SOLO[type] || []);
  for (const [a, b, joint] of PORT_PAIRS) if (a === type || b === type) out.add(joint);
  return [...out];
}

export const PORT_TYPES = [...new Set([...PORT_PAIRS.flatMap(([a, b]) => [a, b]), ...Object.keys(SOLO)])];
