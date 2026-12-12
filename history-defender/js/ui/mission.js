// A mission on screen: the brief, the banners of arrival and of each act, the notices that answer
// X (found, a wrong call, a sneak exposed, a local wrongly accused), what a fight wins back, the
// "what would have been lost" card and the debrief. The cards people and sights speak through are
// ui/lore.js's; personCard and sightCard here make them for a mission. Everything that decides what
// is shown is a pure view model, and the markup is made from the view alone (tests/mission-ui.test.js).
//
//   createMissionUI({parent, touch}) -> {
//     brief(def, onGo, onBack?)       a card that waits: Enter or E begins (Esc is onBack, or begins)
//     arrival(def), act(act, def?)    a banner that fades: where and when; the act that begins
//     found(anomaly | effect)         notices, top right, that stay as long as they take to read and
//     wrongMark({title, why, source, penalty, charged})        never stop the game: a fight may be
//     exposed(correction, {later})    starting, and no card may open in one (later: a line now, the
//                                     whole of it at calm(), when its skirmish is over)
//     wrongAccusation({role, source?, penalty?})
//     yielded(name), hint(text)
//     corrected(corrections, onClose) a card that waits: what he was told in a world he has left
//                                     unhealed, each line with its truth (the engine's `corrections`)
//     healed(lost, onClose)           a card that waits: what would have been lost
//     debrief(debrief, {onCasebook, onClose})                  a card that waits; the casebook opens
//                                     over it and it is still there when the book is shut
//     returnCard(thing, {onChoose, onClose})                   a card that waits: a thing under glass at
//                                     its return plinth, what the Collectors' label says of it, and
//                                     its choices of where and when it belongs (1 to 4, or a tap);
//                                     onChoose(choice id) is the page's, and the card stays up
//     returnAnswer(effect)            the engine's answer: `wrongReturn` strikes that choice out on
//                                     the card and says what is so; `returned` puts the card away
//     returned(effect)                a notice: sent home, why it belongs there, its label put right
//     station(effect)                 a notice: a station of the shutdown done, or undone
//     shown                           a card that waits is up (the page sends no ticks, takes no fire)
//     kind                            which: 'brief' | 'healed' | 'debrief' | 'corrected' | 'return' | null
//     key(e) -> handled               the page gives it keys while `shown`
//     close()                         everything off the screen, no callback called (leaving a world)
//     dispose()
//   }
//   personCard(entry, page, {mission, healed, isNew}) -> ui/lore.js card
//   sightCard(entry, {mission, healed, kicker, isNew}) -> ui/lore.js card
//
// THE TRUTHFULNESS RULE, on the screen:
// - During a mission no person's card shows a source or "noted", whoever they are: a sneak has no
//   source and is never noted, so either would tell the player which card to challenge. A sneak's
//   card and a local's have the same fields and the same markup. Sights keep "How we know".
// - A false sentence (a sneak's slip) is drawn in exactly one way: struck through, as what a
//   Collector said, with the truth and the truth's source in the same block. A correction that
//   arrives without a truth or a source is not drawn at all (`told` drops it).
// - Every "this does not belong", every "this belongs here" and every "what would have been lost"
//   carries its source line under "How we know".
// - At a return plinth the Collectors' label is shown only as what they wrote, right or wrong alike
//   (so it is no tell), and a wrong one is struck through with the truth beside it the moment the
//   thing goes home, at the debrief and in the casebook. A choice is an answer offered, not a fact;
//   one chosen wrongly is struck out on the card and answered in the lore's own words.
import { theRole } from '../core/lore.js';

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const cap = (s) => { const t = String(s ?? '').trim(); return t.charAt(0).toUpperCase() + t.slice(1); };
const str = (s) => typeof s === 'string' && s.trim().length > 0;

/** What the player may say back to a card. */
export const ACTIONS = Object.freeze({
  challenge: Object.freeze({ key: 'X', label: 'that is not right', act: 'challenge' }),
  mark: Object.freeze({ key: 'X', label: 'this does not belong', act: 'mark' }),
});

/** Seconds as m:ss. */
export function clock(secs) {
  const s = Math.max(0, Math.floor(Number(secs) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
/** Three stars, n of them filled. */
export const stars = (n) => { const k = Math.max(0, Math.min(3, Math.round(Number(n) || 0))); return '★'.repeat(k) + '☆'.repeat(3 - k); };

// ── The cards people and sights speak through ────────────────────────────────────────────────────

/**
 * What a person says. `entry` is a lore person ({id, role, lines, source, certainty}) or a sneak's
 * role (mission/sneaks.js sneakRole); in a mission not yet healed the two give cards of one shape.
 */
export function personCard(entry, page = 0, { mission = null, healed = false, isNew = false } = {}) {
  const on = !!mission && !healed;
  const lines = entry?.lines ?? [];
  const p = Math.max(0, Math.min(lines.length - 1, page | 0));
  const bare = on || !str(entry?.source);
  return {
    kind: 'person', key: entry?.id ?? null, kicker: cap(entry?.role), text: lines[p] ?? '',
    source: bare ? null : entry.source, certainty: bare ? null : entry.certainty ?? null,
    more: p < lines.length - 1, isNew: !on && !!isNew && p === 0,
    noSource: bare, actions: on ? [ACTIONS.challenge] : [],
  };
}

/** What a sight is. It keeps "How we know": the sights are how the player learns what is true. */
export function sightCard(entry, { mission = null, healed = false, kicker = '', isNew = false } = {}) {
  const on = !!mission && !healed;
  return {
    kind: 'sight', key: entry?.id ?? null, kicker: cap(kicker), title: entry?.title ?? '', text: entry?.text ?? '',
    source: entry?.source ?? null, certainty: entry?.certainty ?? null,
    more: false, isNew: !!isNew, noSource: !str(entry?.source), actions: on ? [ACTIONS.mark] : [],
  };
}

// ── View models ──────────────────────────────────────────────────────────────────────────────────

export const briefView = (def) => ({ kind: 'brief', kicker: `Mission ${def.n}`, title: def.title, when: def.when, text: def.brief });
export const arrivalView = (def) => ({ name: def.when, sub: def.title });

const ACTS = Object.freeze({
  investigate: { name: 'Investigate', sub: 'Find what does not belong. Ask the people; read the sights.' },
  fight: { name: 'Collectors', sub: 'Stun them back to their own time. Nobody is hurt.' },
  restore: { name: 'Restore', sub: 'Put it right, the way it was really done.' },
  done: { name: 'History runs true', sub: 'The timeline heals.' },
});
/** The Vault's own acts: its things are sent home, and its restore is the engine's shutdown. */
const VAULT_ACTS = Object.freeze({
  investigate: { name: 'Send it home', sub: 'At each plinth, choose where and when the thing belongs.' },
  restore: { name: 'Shut it down', sub: 'The engine\'s three stations, in their order.' },
  done: { name: 'The Vault folds', sub: 'Out of time, with nobody in it.' },
});
const returnsOf = (def) => !!def?.anomalies?.length && def.anomalies.every((a) => a.kind === 'return');
export const actView = (act, def = null) => { const v = (returnsOf(def) && VAULT_ACTS[act]) || ACTS[act]; return v ? { ...v } : null; };

/** An anomaly marked (the record's anomaly, or the engine's `found` effect). */
export function foundView(a) {
  return { kind: 'found', kicker: 'This does not belong', tally: a?.n && a?.of ? `${a.n} of ${a.of}` : null, title: a?.title ?? '', text: a?.why ?? '', source: a?.source ?? a?.truth?.source ?? null };
}
const cost = (penalty, charged = true) => (charged !== false && penalty > 0 ? `+${penalty} s` : null);
/** A real sight marked: why it belongs. */
export function wrongMarkView({ title, why, source, penalty = 0, charged = true } = {}) {
  return { kind: 'wrong', kicker: 'This belongs here', cost: cost(penalty, charged), title: title ?? '', text: why ?? '', source: source ?? null };
}
/** A correction fit to draw: the false line only with its truth and the truth's source. */
const sound = (c) => !!c && str(c.says) && str(c.truth) && str(c.source);
/**
 * A sneak exposed: what it said, struck through, and what is so. brief: the line shown while its
 * skirmish lasts (a fight has the screen; the whole of it follows when the fight is over).
 */
export function exposedView(correction, { brief = false } = {}) {
  const ok = !brief && sound(correction);
  return { kind: 'exposed', kicker: 'No local: a Collector', says: ok ? correction.says : null, truth: ok ? correction.truth : null, source: ok ? correction.source : null };
}
/** A local wrongly accused. `source` (that person's own) shows that what they said holds. */
export function wrongAccusationView({ role = null, source = null, penalty = 0 } = {}) {
  return { kind: 'accused', kicker: 'A real local', cost: cost(penalty), text: role ? `${cap(theRole(role))} is who they say they are.` : 'That is who they say they are.', source: str(source) ? source : null };
}
/** A label's words on one line (its plate breaks them in two). */
export const labelLine = (text) => String(text ?? '').split('\n').map((t) => t.trim()).filter(Boolean).join(' · ');
/**
 * A thing at its return plinth (the record's anomaly of kind 'return'): the card's view. tried: the
 * choice ids already answered wrongly; last: the engine's last `wrongReturn` for it, or null.
 */
export function returnView(a, { tried = [], last = null } = {}) {
  return {
    kind: 'return', kicker: 'Return plinth', title: a?.title ?? '', label: labelLine(a?.label?.text),
    ask: 'Where and when does it belong?',
    choices: (a?.choices ?? []).map((c, i) => ({ id: c.id, key: `${i + 1}`, text: c.text, tried: tried.includes(c.id) })),
    wrong: last && str(last.no) ? { text: last.no, source: str(last.source) ? last.source : null, cost: cost(last.penalty, last.charged) } : null,
  };
}
/** A thing sent home (the engine's `returned`): where to, why, and its label put right if it was wrong. */
export function returnedView(e) {
  const lb = e?.label && str(e.label.says) && str(e.label.truth) ? { says: e.label.says, truth: e.label.truth } : null;
  return { kind: 'returned', kicker: 'Sent home', tally: e?.n && e?.of ? `${e.n} of ${e.of}` : null, title: e?.title ?? '', home: e?.home ?? '', text: e?.why ?? '', says: lb?.says ?? null, truth: lb?.truth ?? null, source: e?.source ?? null };
}
/** A station of the shutdown: done (`stationDone`), or worked out of order and undone (`stationWrong`). */
export function stationView(e) {
  const wrongly = e?.type === 'stationWrong';
  return { kind: wrongly ? 'undone' : 'station', kicker: wrongly ? 'Undone' : e?.n && e?.of ? `The engine · ${e.n} of ${e.of}` : 'The engine', cost: wrongly ? cost(e?.penalty) : null, title: cap(e?.name), text: e?.text ?? '' };
}
/** The Curator held at last (the Vault): stunned, and kept until the Vault goes. The time-guard's own story, so no source. */
export const heldView = () => ({ kind: 'station', kicker: 'Held', title: 'The Curator', text: 'Stunned at last, and on its knees in the engine hall. It goes home when the Vault goes.' });
export const yieldedView = (name) => ({ kind: 'yield', kicker: 'Won back', title: cap(name) });
export const hintView = (text) => ({ kind: 'hint', kicker: 'A thought', text: text ?? '' });
/** What would have been lost (a record's `lost`; the Vault's carries a kicker and a heading of its own, and no source: it is the guard's story). */
export const healedView = (lost) => ({ kind: 'healed', kicker: str(lost?.kicker) ? lost.kicker : 'The timeline heals', heading: str(lost?.heading) ? lost.heading : 'What would have been lost', title: lost?.title ?? '', text: lost?.text ?? '', source: lost?.source ?? null });

const NOTE = (heard, caught) => (caught
  ? (heard ? 'You heard it and caught them.' : 'You caught them before they could say it to you.')
  : (heard ? 'You heard it and let it pass.' : 'You never heard it: this one was not found out.'));
/** Corrections fit to draw: [{who, says, truth, source, note?}]. */
export function told(corrections, { notes = false } = {}) {
  return (corrections ?? []).filter(sound).map((c) => (c.kind === 'label'
    // what the Collectors wrote on a case (the Vault): read, not heard
    ? { who: str(c.who) ? c.who : 'The Collectors\' label', verb: 'read', says: c.says, truth: c.truth, source: c.source, ...(notes ? { note: c.caught ? 'You sent it home all the same.' : 'It was still under glass.' } : {}) }
    : {
      who: `A Collector dressed as ${str(c.role) ? c.role : 'a local'}`, says: c.says, truth: c.truth, source: c.source,
      ...(notes ? { note: NOTE(!!c.heard, !!c.caught) } : {}),
    }));
}
export const correctedView = (corrections) => ({ kind: 'corrected', kicker: 'Before you go on', heading: 'What you were told there', told: told(corrections) });

/** Wrong choices fit to draw: what was chosen only with where the thing truly went, why, and how we know. */
export const missesView = (misses) => (misses ?? []).filter((m) => str(m?.chose) && str(m?.home) && str(m?.why) && str(m?.source)).map((m) => ({ title: m.title ?? '', chose: m.chose, home: m.home, why: m.why, source: m.source }));

/** The debrief (mission/casebook.js debriefOf, with the engine's `commendations`). */
export function debriefView(d) {
  // A mission of returns (the Vault) has no locals and no sneaks: what counts is what went home.
  const rows = d.returns ? [
    { label: 'Time', value: clock(d.time), note: `par ${clock(d.par)}` },
    { label: 'Sent home', value: `${d.found} of ${d.of}` },
    { label: 'Wrong choices', value: `${d.wrongMarks ?? 0}` },
  ] : [
    { label: 'Time', value: clock(d.time), note: `par ${clock(d.par)}` },
    { label: 'Found', value: `${d.found} of ${d.of}` },
    { label: 'Sneaks caught', value: `${d.caught} of ${d.sneaks ?? d.corrections?.length ?? 0}` },
    { label: 'Wrong calls', value: `${d.wrongMarks ?? 0}` },
    { label: 'Locals accused', value: `${d.wrongAccusations ?? 0}` },
  ];
  if (d.recalls > 0) rows.push({ label: 'Recalled', value: `${d.recalls}` });
  return {
    kind: 'debrief', kicker: 'History put right', title: d.title ?? '', when: d.when ?? '',
    stars: stars(d.stars), score: `${d.score}`, max: `${d.max}`, rows,
    commendations: Number.isInteger(d.commendations) ? d.commendations : null,
    told: told(d.corrections, { notes: true }),
    toldHeading: d.returns ? 'What their labels said' : 'What they told you',
    missed: (d.missed ?? []).map((m) => ({ title: m.title, why: m.why, source: m.source })),
    misses: missesView(d.misses),
    saved: d.lost?.title ?? null,
    // the record's own closing words, when it has any (the guard's story, not history: no source)
    after: str(d.epilogue) ? d.epilogue : null,
  };
}

/**
 * Notices kept back for when a fight is over (a sneak's correction: its skirmish begins the moment
 * it is exposed): hold(view); release() -> the views held, in order, once.
 */
export function heldNotes() {
  let list = [];
  return { hold(v) { if (v) list.push(v); }, release() { const out = list; list = []; return out; }, get size() { return list.length; } };
}
/** How long an act's banner stands, in seconds: a fight's is brief (the Collectors are already coming in under it). */
export const bannerSecs = (act) => (act === 'fight' ? 1.8 : 3.6);

/** How long a notice stays, in seconds: long enough to read it. */
export function readTime(v) {
  const chars = ['title', 'home', 'text', 'says', 'truth', 'source'].reduce((n, k) => n + (v?.[k]?.length ?? 0), 0);
  return Math.max(5, Math.min(16, 3 + chars / 22));
}

// ── Markup ───────────────────────────────────────────────────────────────────────────────────────

const how = (source, label = 'How we know') => (str(source) ? `<div class="how"><i>${label}:</i> ${esc(source)}</div>` : '');
const kick = (v, extra = null) => `<div class="k"><span>${esc(v.kicker)}</span>${extra ? `<span class="x">${esc(extra)}</span>` : ''}</div>`;
/** The one way a false sentence is drawn. */
const struck = (says) => `<p class="said"><s>${esc(says)}</s></p>`;

export function noticeHTML(v) {
  switch (v.kind) {
    case 'found': return `${kick(v, v.tally)}<h4>${esc(v.title)}</h4><p>${esc(v.text)}</p>${how(v.source)}`;
    case 'wrong': return `${kick(v, v.cost)}<h4>${esc(v.title)}</h4><p>${esc(v.text)}</p>${how(v.source)}`;
    case 'exposed': return v.says ? `${kick(v)}${struck(v.says)}<p>${esc(v.truth)}</p>${how(v.source)}` : kick(v);
    case 'accused': return `${kick(v, v.cost)}<p>${esc(v.text)}</p>${how(v.source, 'How we know what they told you')}`;
    case 'yield': return `${kick(v)}<h4>${esc(v.title)}</h4>`;
    // (a wrong label is struck through with what is so straight after it: the why, and the label's own truth where the why does not already say it)
    case 'returned': return `${kick(v, v.tally)}<h4>${esc(v.title)}</h4><p class="home">${esc(v.home)}</p>${v.says ? `<div class="who">The Collectors’ label read:</div>${struck(v.says)}` : ''}<p>${esc(v.text)}</p>${v.says && !v.text.includes(v.truth) ? `<p>${esc(v.truth)}</p>` : ''}${how(v.source)}`;
    case 'station': return `${kick(v)}<h4>${esc(v.title)}</h4><p>${esc(v.text)}</p>`;
    case 'undone': return `${kick(v, v.cost)}<h4>${esc(v.title)}</h4><p>${esc(v.text)}</p>`;
    default: return `${kick(v)}<p>${esc(v.text)}</p>`;
  }
}

/** Wrong choices put right: each struck through, with where the thing went, why, and how we know, in the same item. */
export function missesHTML(list) {
  return `<ul class="told">${list.map((m) => `<li><div class="who">${esc(m.title)}: you chose</div>${struck(m.chose)}<p class="truth"><i>It went home to:</i> ${esc(m.home)}</p><p>${esc(m.why)}</p>${how(m.source)}</li>`).join('')}</ul>`;
}

/** A list of corrections: each false line struck through, with the truth and its source in the same item. */
export function toldHTML(list) {
  return `<ul class="told">${list.map((t) => `<li><div class="who">${esc(t.who)} ${t.verb ?? 'said'}:</div>${struck(t.says)}<p class="truth">${esc(t.truth)}</p>${how(t.source)}${t.note ? `<div class="note">${esc(t.note)}</div>` : ''}</li>`).join('')}</ul>`;
}

const btn = (what, label, key, { primary = false, touch = false } = {}) => `<button data-do="${what}"${primary ? ' class="primary"' : ''}>${esc(label)}${touch || !key ? '' : ` <kbd>${esc(key)}</kbd>`}</button>`;

export function modalHTML(v, { touch = false } = {}) {
  if (v.kind === 'brief') {
    return `${kick(v)}<h2>${esc(v.title)}</h2><div class="when">${esc(v.when)}</div><div class="rule"></div><p class="lead">${esc(v.text)}</p>
      <div class="buttons">${btn('go', 'Begin', 'Enter', { primary: true, touch })}</div>`;
  }
  if (v.kind === 'healed') {
    return `${kick(v)}<h3>${esc(v.heading)}</h3><h2>${esc(v.title)}</h2><div class="rule"></div><p class="lead">${esc(v.text)}</p>${how(v.source)}
      <div class="buttons">${btn('go', 'Go on', 'Enter', { primary: true, touch })}</div>`;
  }
  if (v.kind === 'corrected') {
    return `${kick(v)}<h2>${esc(v.heading)}</h2><div class="rule"></div>${toldHTML(v.told)}
      <div class="buttons">${btn('go', 'Understood', 'Enter', { primary: true, touch })}</div>`;
  }
  if (v.kind === 'return') {
    // (the answer to a wrong choice stands above the choices: on a phone's short screen what is below them is out of sight)
    return `${kick(v)}<h2>${esc(v.title)}</h2><div class="plate"><i>The Collectors’ label reads:</i> <span>${esc(v.label)}</span></div><div class="rule"></div>
      ${v.wrong ? `<div class="no"><div class="k"><span>Not there</span>${v.wrong.cost ? `<span class="x">${esc(v.wrong.cost)}</span>` : ''}</div><p>${esc(v.wrong.text)}</p>${how(v.wrong.source)}</div>` : ''}
      <p class="lead">${esc(v.ask)}</p>
      <div class="choices">${v.choices.map((c) => `<button data-do="choose:${esc(c.id)}"${c.tried ? ' class="tried" disabled' : ''}>${touch ? '' : `<kbd>${esc(c.key)}</kbd>`}<span>${c.tried ? `<s>${esc(c.text)}</s>` : esc(c.text)}</span></button>`).join('')}</div>
      <div class="buttons">${btn('back', 'Step back', 'Esc', { touch })}</div>`;
  }
  // The debrief.
  return `${kick(v)}<h2>${esc(v.title)}</h2><div class="when">${esc(v.when)}</div>
    <div class="result"><span class="stars">${v.stars}</span><span class="score"><b>${esc(v.score)}</b> of ${esc(v.max)}</span></div>
    <dl class="rows">${v.rows.map((r) => `<div><dt>${esc(r.label)}</dt><dd>${esc(r.value)}${r.note ? ` <small>${esc(r.note)}</small>` : ''}</dd></div>`).join('')}</dl>
    ${v.commendations != null ? `<div class="comm">${v.commendations > 0 ? `Commendations earned: <b>${v.commendations}</b>` : 'No new commendations: your best still stands.'}</div>` : ''}
    ${v.saved ? `<div class="saved">Saved: ${esc(v.saved)}</div>` : ''}
    ${v.told.length ? `<h4>${esc(v.toldHeading ?? 'What they told you')}</h4>${toldHTML(v.told)}` : ''}
    ${v.misses?.length ? `<h4>Where you chose wrong</h4>${missesHTML(v.misses)}` : ''}
    ${v.missed.length ? `<h4>What you did not find</h4><ul class="missed">${v.missed.map((m) => `<li><b>${esc(m.title)}</b><p>${esc(m.why)}</p>${how(m.source)}</li>`).join('')}</ul>` : ''}
    ${v.after ? `<div class="rule"></div><p class="after">${esc(v.after)}</p>` : ''}
    <div class="buttons">${btn('casebook', 'Open the casebook', 'Tab', { touch })}${btn('go', 'Carry on', 'Enter', { primary: true, touch })}</div>`;
}

/**
 * What a key does to a card that waits: 'go' | 'back' | 'casebook' | 'down' | 'up' | null. A key
 * held down from before the card came up (E from the bench, Enter) never dismisses it unread.
 */
export function modalKey(e, kind) {
  if (e.code === 'ArrowDown') return 'down';
  if (e.code === 'ArrowUp') return 'up';
  if (e.repeat) return null;
  if (kind === 'return') {
    // a choice by its number; nothing else answers (Enter or E held over from opening it must not choose)
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(e.code ?? '');
    return digit ? `pick:${digit[1]}` : e.code === 'Escape' ? 'back' : null;
  }
  if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space' || e.code === 'KeyE') return 'go';
  if (e.code === 'Escape') return 'back';
  if (kind === 'debrief' && (e.code === 'Tab' || e.code === 'KeyC')) return 'casebook';
  return null;
}

// ── On the page ──────────────────────────────────────────────────────────────────────────────────

const CSS = `
.mis-banner { position: absolute; top: 21%; left: 50%; transform: translateX(-50%); text-align: center; opacity: 0; transition: opacity 1.2s; pointer-events: none; text-shadow: 0 2px 10px rgba(0,0,0,.9); max-width: 92vw;
  /* a soft dark ground of its own: over a lit sign in the world (the Vault's ARRIVALS, straight ahead on arriving) the words ran into the sign's */
  padding: 16px 56px 18px; margin-top: -16px; background: radial-gradient(ellipse closest-side, rgba(6,4,10,.74), rgba(6,4,10,.5) 62%, rgba(6,4,10,0)); }
.mis-banner.on { opacity: 1; transition: opacity .5s; }
.mis-banner.fight { transition: opacity .5s; } /* (and gone as quickly: the fight is under it) */
.mis-banner .name { font-size: 32px; font-variant: small-caps; letter-spacing: .12em; color: var(--paper); }
.mis-banner .sub { font-size: 15.5px; font-style: italic; opacity: .9; margin-top: 2px; }
.mis-banner .rule { width: 180px; height: 1px; margin: 8px auto 0; background: linear-gradient(90deg, transparent, var(--brass), transparent); }
.mis-banner.fight .name { color: #cdb8ff; }
.mis-banner.fight .rule { background: linear-gradient(90deg, transparent, #7a44ff, transparent); }
.mis-banner.done .name { color: #f0cf8a; }

.mis-notes { position: absolute; top: 62px; right: max(16px, env(safe-area-inset-right)); width: min(390px, 44vw); display: flex; flex-direction: column; gap: 8px; pointer-events: none; z-index: 2; }
.mis-note { pointer-events: auto; cursor: pointer; background: rgba(18,13,9,.94); border: 1px solid var(--rule); border-left: 3px solid var(--brass); border-radius: 3px; padding: 9px 14px 9px 13px; text-align: left;
  box-shadow: 0 8px 26px rgba(0,0,0,.5); opacity: 0; transform: translateX(14px); transition: opacity .3s, transform .3s; }
.mis-note.on { opacity: 1; transform: none; }
.mis-note.exposed { border-left-color: #7a44ff; }
.mis-note.wrong, .mis-note.accused { border-left-color: var(--red); }
.mis-note.yield { border-left-color: #f0cf8a; }
.mis-note.hint { border-left-color: rgba(233,220,192,.6); }
.mis-note .k, .mis-card .k { font-variant: small-caps; letter-spacing: .12em; color: var(--brass); font-size: 13px; display: flex; justify-content: space-between; gap: 12px; }
.mis-note.exposed .k { color: #b69cff; }
.mis-note .k .x { font-variant: normal; letter-spacing: .02em; color: var(--paper); font: 12px Menlo, monospace; opacity: .9; }
.mis-note.wrong .k .x, .mis-note.accused .k .x { color: #ff9a80; }
.mis-note h4 { margin: 2px 0 3px; font-weight: normal; font-size: 16.5px; color: var(--paper); }
.mis-note p { margin: 2px 0 5px; font-size: 14px; line-height: 1.42; }
.mis-note .how, .mis-card .how { font: 12px/1.4 -apple-system, "Helvetica Neue", sans-serif; opacity: .74; border-top: 1px solid rgba(212,164,90,.25); padding-top: 5px; margin-top: 4px; }
.mis-note .how i, .mis-card .how i { font-style: normal; color: var(--brass); }
.mis-note .said, .mis-card .said { font-style: italic; opacity: .78; }
.mis-note .said::before, .mis-card .said::before { content: '\\201C'; }
.mis-note .said::after, .mis-card .said::after { content: '\\201D'; }
.mis-note s, .mis-card s { text-decoration: line-through; text-decoration-color: var(--red); text-decoration-thickness: 1.5px; }

.mis-modal { position: fixed; inset: 0; z-index: 9; display: flex; align-items: center; justify-content: center; pointer-events: auto; padding: 14px;
  background: radial-gradient(ellipse at center, rgba(10,7,4,.3), rgba(6,4,2,.72)); opacity: 0; transition: opacity .3s; }
.mis-modal.on { opacity: 1; }
.mis-modal[hidden] { display: none; }
/* A return's card stands aside, at the right, and the picture is left clear beside it: the thing under glass is to be seen (main.js caseViewNow). */
/* A card taller than the window (a phone held sideways, a long answer): the foot of the card says there is more below, until it has been scrolled to. */
.mis-card.more::after { content: '\\25BE  more below'; position: sticky; bottom: -18px; display: block; margin: 0 -30px -18px; padding: 22px 0 7px; text-align: center; font: 11.5px -apple-system, "Helvetica Neue", sans-serif;
  letter-spacing: .14em; text-transform: uppercase; color: var(--brass); background: linear-gradient(rgba(18,13,9,0), rgba(18,13,9,.97) 62%); pointer-events: none; }
@media (min-width: 760px) {
  .mis-modal.aside { justify-content: flex-end; padding-right: max(3.5vw, 14px); background: linear-gradient(90deg, rgba(6,4,2,0) 0%, rgba(6,4,2,.06) 36%, rgba(6,4,2,.7) 100%); }
  .mis-modal.aside .mis-card { width: min(600px, 56vw); }
}
.mis-card { width: min(600px, 100%); max-height: 100%; overflow-y: auto; text-align: left; background: rgba(18,13,9,.92); border: 1px solid var(--rule); border-radius: 4px; padding: 22px 30px 18px;
  box-shadow: 0 14px 44px rgba(0,0,0,.6), inset 0 0 0 4px rgba(0,0,0,.25), inset 0 0 0 5px rgba(212,164,90,.16); touch-action: pan-y; }
.mis-card.debrief { width: min(680px, 100%); }
.mis-card h2 { margin: 3px 0 0; font-weight: normal; font-size: 26px; color: var(--paper); letter-spacing: .02em; }
.mis-card h3 { margin: 8px 0 0; font-weight: normal; font-style: italic; font-size: 14.5px; opacity: .8; }
.mis-card h4 { margin: 16px 0 6px; font-weight: normal; font-variant: small-caps; letter-spacing: .12em; color: var(--brass); font-size: 14px; border-bottom: 1px solid rgba(212,164,90,.25); padding-bottom: 3px; }
.mis-card .when { font-style: italic; opacity: .8; font-size: 14.5px; }
.mis-card .rule { height: 1px; margin: 10px 0 10px; background: linear-gradient(90deg, rgba(212,164,90,.6), transparent); }
.mis-card .lead { margin: 0 0 10px; font-size: 16.5px; line-height: 1.5; }
.mis-card .result { display: flex; align-items: baseline; gap: 18px; margin: 10px 0 8px; }
.mis-card .stars { font-size: 30px; letter-spacing: .08em; color: #f0cf8a; text-shadow: 0 0 12px rgba(240,207,138,.35); }
.mis-card .score { font-size: 15px; opacity: .85; }
.mis-card .score b { font-weight: normal; font-size: 24px; color: var(--paper); opacity: 1; }
.mis-card .rows { display: grid; grid-template-columns: repeat(auto-fit, minmax(96px, 1fr)); gap: 8px 12px; margin: 6px 0 8px; }
.mis-card .rows dt { font: 11px -apple-system, "Helvetica Neue", sans-serif; text-transform: uppercase; letter-spacing: .08em; opacity: .6; }
.mis-card .rows dd { margin: 0; font-size: 17px; color: var(--paper); }
.mis-card .rows small { font: 11.5px -apple-system, "Helvetica Neue", sans-serif; opacity: .6; }
.mis-card .comm, .mis-card .saved { font-size: 14px; opacity: .9; }
.mis-card .after { font-size: 15px; line-height: 1.5; font-style: italic; margin: 10px 0 4px; }
.mis-card .comm b { color: #f0cf8a; font-weight: normal; font-size: 16px; }
.mis-card ul { list-style: none; margin: 0; padding: 0; }
.mis-card li { margin: 0 0 12px; }
.mis-card li p { margin: 2px 0 3px; font-size: 14.5px; line-height: 1.45; }
.mis-card .who, .mis-card .note { font: 12px -apple-system, "Helvetica Neue", sans-serif; opacity: .66; }
.mis-card .note { margin-top: 3px; font-style: italic; }
.mis-card .missed b { font-weight: normal; color: var(--paper); font-size: 15.5px; }
.mis-card .plate { margin: 8px 0 2px; font-size: 14px; opacity: .95; }
.mis-card .plate i { opacity: .7; }
.mis-card .plate span { font: 12.5px/1.3 "Avenir Next", "Helvetica Neue", sans-serif; letter-spacing: .16em; text-transform: uppercase; color: #cdb8ff; margin-left: 6px; }
.mis-card .choices { display: flex; flex-direction: column; gap: 8px; margin: 4px 0 6px; }
.mis-card .choices button { display: flex; align-items: baseline; gap: 10px; text-align: left; font-size: 15.5px; line-height: 1.35; padding: 11px 14px; }
.mis-card .choices button kbd { margin: 0; opacity: .8; border: 1px solid var(--rule); border-radius: 3px; padding: 1px 6px; }
.mis-card .choices button.tried { opacity: .5; cursor: default; }
.mis-card .no { margin: 2px 0 12px; padding: 8px 12px; border-left: 3px solid var(--red); background: rgba(255,90,58,.07); }
.mis-card .no .k { color: #ff9a80; } .mis-card .no .k .x { font: 12px Menlo, monospace; }
.mis-card .no p { margin: 3px 0 4px; font-size: 14.5px; line-height: 1.45; }
.mis-note.returned { border-left-color: #f0cf8a; } .mis-note.returned .home { font-style: italic; color: var(--paper); }
.mis-note.station { border-left-color: #9d7dff; } .mis-note.undone { border-left-color: var(--red); } .mis-note.undone .k .x { color: #ff9a80; }
.mis-note .who { font: 12px -apple-system, "Helvetica Neue", sans-serif; opacity: .66; margin-top: 4px; }
.mis-card .buttons { display: flex; flex-wrap: wrap; gap: 10px; justify-content: flex-end; margin: 16px 0 0; }
.mis-card.debrief .buttons, .mis-card.corrected .buttons { position: sticky; bottom: -18px; margin: 10px -30px -18px; padding: 12px 30px 16px; background: linear-gradient(180deg, rgba(18,13,9,0), rgba(18,13,9,.97) 30%); }
.mis-card button { font: 15px/1 Georgia, serif; color: var(--ink); background: rgba(255,240,210,.06); border: 1px solid var(--rule); border-radius: 3px; padding: 9px 16px; cursor: pointer; letter-spacing: .03em; }
.mis-card button.primary { background: var(--brass); color: #1e1408; border-color: var(--brass); }
.mis-card kbd { font: 11px Menlo, monospace; opacity: .7; margin-left: 6px; }
@media (max-height: 520px) {
  .mis-banner { top: 15%; } .mis-banner .name { font-size: 24px; } .mis-banner .sub { font-size: 13px; }
  .mis-notes { top: 44px; width: min(320px, 42vw); } .mis-note { padding: 6px 10px; } .mis-note h4 { font-size: 14px; } .mis-note p { font-size: 12.5px; } .mis-note .how { font-size: 11px; }
  .mis-modal { padding: 6px; } .mis-card { padding: 12px 18px 10px; } .mis-card h2 { font-size: 20px; } .mis-card .lead { font-size: 14px; } .mis-card .stars { font-size: 22px; } .mis-card .buttons { margin-top: 8px; }
  .mis-card .choices { gap: 6px; } .mis-card .choices button { padding: 8px 12px; font-size: 14px; } .mis-card .plate { font-size: 12.5px; margin-top: 4px; } .mis-card .no { padding: 5px 10px; margin-bottom: 8px; } .mis-card .no p { font-size: 13px; }
  .mis-card.debrief .buttons, .mis-card.corrected .buttons { bottom: -10px; margin: 6px -18px -10px; padding: 8px 18px 10px; }
}
`;

const MAX_NOTES = 3;

export function createMissionUI({ parent = document.body, touch = false } = {}) {
  if (!document.getElementById('mission-style')) {
    const st = document.createElement('style');
    st.id = 'mission-style'; st.textContent = CSS;
    document.head.appendChild(st);
  }
  const el = (cls) => { const d = document.createElement('div'); d.className = cls; return d; };
  const banner = el('mis-banner'), notes = el('mis-notes'), modal = el('mis-modal'), card = el('mis-card');
  modal.hidden = true;
  modal.setAttribute('role', 'dialog');
  modal.appendChild(card);
  parent.append(banner, notes, modal);

  // A banner that fades.
  let bannerT = 0;
  function showBanner(v, cls = '', secs = 3.6) {
    if (!v) return;
    clearTimeout(bannerT);
    banner.className = `mis-banner ${cls}`;
    banner.innerHTML = `<div class="name">${esc(v.name)}</div><div class="sub">${esc(v.sub)}</div><div class="rule"></div>`;
    requestAnimationFrame(() => banner.classList.add('on'));
    bannerT = setTimeout(() => banner.classList.remove('on'), secs * 1000);
  }

  // Notices: the newest lowest, three at most.
  const live = new Set(), held = heldNotes(), lines = [];
  function drop(n) {
    if (!live.delete(n)) return;
    clearTimeout(n.t);
    n.el.classList.remove('on');
    setTimeout(() => n.el.remove(), 320);
  }
  function note(v) {
    const n = { el: el(`mis-note ${v.kind}`), t: 0 };
    n.el.innerHTML = noticeHTML(v);
    n.el.addEventListener('click', (e) => { e.stopPropagation(); drop(n); });
    notes.appendChild(n.el);
    live.add(n);
    while (live.size > MAX_NOTES) drop(live.values().next().value);
    requestAnimationFrame(() => n.el.classList.add('on'));
    n.t = setTimeout(() => drop(n), readTime(v) * 1000);
    return n;
  }

  // A card that waits.
  let open = null; // {kind, go, back, casebook}
  function shut() {
    open = null;
    modal.classList.remove('on');
    modal.hidden = true;
  }
  function act(what) {
    const o = open;
    if (!o) return;
    if (o.kind === 'return') {
      // a choice is the page's to answer; the card stays until the thing goes home or he steps back
      const m = /^(choose|pick):(.+)$/.exec(what);
      const id = m?.[1] === 'pick' ? o.thing.choices[Number(m[2]) - 1]?.id : m?.[2];
      if (id && !o.tried.includes(id)) { o.choose?.(id); return; }
      if (what !== 'back') return;
    }
    if (what === 'casebook') { o.casebook?.(); return; } // the book opens over the debrief
    shut();
    (what === 'back' ? o.back ?? o.go : o.go)?.();
  }
  function wait(view, handlers) {
    open = { kind: view.kind, ...handlers };
    clearTimeout(bannerT);
    banner.classList.remove('on'); // a banner still fading would show through the card
    card.className = `mis-card ${view.kind}`;
    modal.classList.toggle('aside', view.kind === 'return'); // a return's card stands aside: the thing itself is to be seen
    if (view.kind === 'return') for (const n of [...live]) drop(n); // (where the last thing's notice still stood: he has gone on to the next)
    card.innerHTML = modalHTML(view, { touch });
    card.scrollTop = 0;
    modal.hidden = false;
    more();
    requestAnimationFrame(() => modal.classList.add('on'));
  }
  /** Whether there is more of the card below what is seen (it scrolls): its foot says so. */
  const more = () => card.classList.toggle('more', card.scrollHeight - card.clientHeight - card.scrollTop > 6);
  card.addEventListener('scroll', more, { passive: true });
  modal.addEventListener('click', (e) => {
    e.stopPropagation();
    const what = e.target?.closest?.('[data-do]')?.dataset.do;
    if (what) act(what);
  });
  function key(e) {
    if (!open) return false;
    const k = modalKey(e, open.kind);
    if (k === 'down' || k === 'up') card.scrollBy({ top: k === 'down' ? 90 : -90, behavior: 'smooth' });
    else if (k) act(k);
    e.preventDefault?.();
    return true;
  }

  return {
    brief(def, onGo, onBack) { wait(briefView(def), { go: onGo, back: onBack }); },
    arrival(def) { showBanner(arrivalView(def), 'arrival', 4.5); },
    act(a, def = null) { showBanner(actView(a, def), a, bannerSecs(a)); },
    found(a) { note(foundView(a)); },
    wrongMark(w) { note(wrongMarkView(w)); },
    /** A sneak exposed. later: its skirmish is on, so a line now and the whole of it at `calm()`. */
    exposed(correction, { later = false } = {}) {
      if (!later) { note(exposedView(correction)); return; }
      lines.push(note(exposedView(correction, { brief: true })));
      held.hold(exposedView(correction));
    },
    /** The field is calm again: what was kept back for it is shown (in place of the line that stood for it). */
    calm() { for (const n of lines.splice(0)) drop(n); for (const v of held.release()) note(v); },
    /** How many notices are kept back for when the field is calm. */
    get kept() { return held.size; },
    wrongAccusation(w) { note(wrongAccusationView(w)); },
    yielded(name) { note(yieldedView(name)); },
    hint(text) { note(hintView(text)); },
    corrected(corrections, onClose) {
      const v = correctedView(corrections);
      if (!v.told.length) { onClose?.(); return; }
      wait(v, { go: onClose });
    },
    healed(lost, onClose) { wait(healedView(lost), { go: onClose }); },
    returnCard(thing, { onChoose, onClose } = {}) { wait(returnView(thing), { thing, tried: [], choose: onChoose, back: onClose, go: onClose }); },
    returnAnswer(e) {
      if (open?.kind !== 'return' || open.thing.id !== e?.id) return;
      if (e.type === 'returned') { shut(); return; }
      if (e.type !== 'wrongReturn') return;
      if (!open.tried.includes(e.choice)) open.tried.push(e.choice);
      card.innerHTML = modalHTML(returnView(open.thing, { tried: open.tried, last: e }), { touch });
      card.scrollTop = 0; // the answer is at the top
      more();
    },
    returned(e) { note(returnedView(e)); },
    station(e) { note(stationView(e)); },
    held() { note(heldView()); },
    debrief(d, { onCasebook, onClose } = {}) { wait(debriefView(d), { go: onClose, casebook: onCasebook }); },
    key,
    get shown() { return !!open; },
    get kind() { return open?.kind ?? null; },
    get notices() { return live.size; },
    /** A fight begins: the notices up go at once (the fight needs the whole picture; what they said is kept for the debrief). */
    hush() { for (const n of [...live]) drop(n); },
    /** Where the left edge of a card standing aside is, as a part of the window's width (0..1); null with no such card up. */
    get asideLeft() {
      if (!open || !modal.classList.contains('aside')) return null;
      const r = card.getBoundingClientRect(), w = modal.getBoundingClientRect().width;
      return w > 0 && r.width > 0 ? r.left / w : null;
    },
    close() {
      shut();
      held.release(); // (leaving the world: what was owed is the corrections card's and the casebook's)
      for (const n of [...live]) drop(n);
      clearTimeout(bannerT);
      banner.classList.remove('on');
    },
    dispose() {
      this.close();
      banner.remove(); notes.remove(); modal.remove();
    },
  };
}
