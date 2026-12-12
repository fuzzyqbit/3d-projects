// Sneaks: Collectors dressed as locals. Pure. A sneak is a world person (render/world-kit/people.js
// draws it like any other) added after the world's own, so the real people's roster indices never
// move; it speaks two lines, one taken word for word from the lore person it imitates and one that
// carries its slip, a false statement. Challenged ("you are no local"), it is exposed.
//
//   sneakPeople(def, rec) -> people defs          each {...person, talk: 'sneak:<id>'}; a caught sneak
//                                                 gives none, nor does a healed or a locked mission
//   withMissionPeople(worldPeople, def, rec) -> people[]      the world's own first, then the sneaks
//   sneakRole(def, talkId) -> {id, role, lines, sneak: true} | null   what the card shows for 'sneak:<id>'
//   sneakOfTalk(def, talkId) -> sneak | null
//   isSlipLine(sneak, page) -> boolean            whether that page of the card is the false one
//   correctionOf(sneak) -> {says, truth, source}
//
// THE TRUTHFULNESS RULE, here: `slip.says` is the only false sentence in the game. It is spoken by
// the sneak alone. sneakRole gives no source and no refs (during a mission no person's card shows a
// source, so its absence is no tell), and nothing here ever writes to the save's lore: hearing a
// sneak is the engine's {type: 'heard'}, never core/lore.js's markFound. correctionOf pairs the
// false sentence with the truth and the truth's source; the debrief and the casebook show it for
// every sneak, heard or not, caught or not (mission/casebook.js).
export const SNEAK_TALK = 'sneak:';

const live = (rec) => !!rec && (rec.state === 'active' || rec.state === 'open');

export function sneakPeople(def, rec) {
  if (!def || def.stub || !live(rec)) return [];
  return (def.sneaks ?? []).filter((s) => !rec.caught.includes(s.id)).map((s) => ({ ...s.person, talk: `${SNEAK_TALK}${s.id}` }));
}

export function withMissionPeople(worldPeople, def, rec) {
  return [...(worldPeople ?? []), ...sneakPeople(def, rec)];
}

export function sneakOfTalk(def, talkId) {
  if (typeof talkId !== 'string' || !talkId.startsWith(SNEAK_TALK)) return null;
  const id = talkId.slice(SNEAK_TALK.length);
  return (def?.sneaks ?? []).find((s) => s.id === id) ?? null;
}

export function sneakRole(def, talkId) {
  const s = sneakOfTalk(def, talkId);
  return s ? { id: s.id, role: s.role, lines: [...s.lines], sneak: true } : null;
}

export const isSlipLine = (sneak, page) => !!sneak && page === sneak.slipAt;

export function correctionOf(sneak) {
  return { says: sneak.slip.says, truth: sneak.slip.truth, source: sneak.slip.source };
}
