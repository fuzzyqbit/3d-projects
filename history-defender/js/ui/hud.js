// The fight's heads-up display, and the mission's standing lines round it: the "+" crosshair that
// spreads as you move, the hit mark, arcs toward whoever hit you, the health bar (bottom left; it
// refills), the squad's pips and the names of those down, the objective and the count of finds
// (top left), the mission clock, the scanner's ring (bottom right), the Curator's bar, callouts,
// the hold-to-revive bar and a prompt. DOM only; its words and numbers are ui/hud-model.js.
// (After Boarding Party's ui/hud.js. Its styles are the HUD block at the foot of style.css.)
//
//   const hud = createHud(root);
//   hud.event(ev, field)        for each field event (combat/field.js drainEvents)
//   hud.update(field, view)     once a frame; view = {objective, act, scanner: {strength}, found, of, time, par, prompt, boss, load}
//                               (load, 0..1: the Vault's engine overload, shown with the count of things sent home)
//   hud.reset()                 a new field, a new world
//   hud.el, hud.armed           its element; whether the crosshair is up (a fight, or field.allowFire)
import { squadSummary, downLine, scannerRing, crosshairGap, foundText, overloadText, clockOf, ammoOf, calloutOf, hurtAngle, BOSS_NAME } from './hud-model.js';
export { hurtAngle } from './hud-model.js';

const h = (tag, cls, parent, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; parent.appendChild(e); return e; };
const restart = (e, cls) => { e.classList.remove('pop', 'stunpop'); void e.offsetWidth; e.classList.add(cls); }; // replay a CSS pop
const ACT_NAMES = { investigate: 'Investigate', fight: 'Fight', restore: 'Restore', done: 'Healed' };
const LINE_FOR = 3500, BRUSH_EVERY = 6000;
const set = (el, text) => { if (el.textContent !== text) el.textContent = text; };

export function createHud(root) {
  const el = h('div', 'fhud', root);
  const cross = h('div', 'crosshair', el); for (let i = 0; i < 4; i++) h('i', '', cross);
  const hit = h('div', 'hitmark', el);
  const dmg = [0, 1, 2].map(() => h('div', 'dmgdir', el)); // arcs toward whoever just hit the agent
  const vignette = h('div', 'vignette', el);
  const recallFlash = h('div', 'recallflash', el);
  // Top left: what to do, how much is found, the clock.
  const brief = h('div', 'brief', el);
  const objective = h('div', 'objective', brief); const actEl = h('span', 'act', objective); const objText = h('span', 'what', objective);
  const tally = h('div', 'tally', brief); const foundEl = h('span', 'found', tally); const clockEl = h('span', 'clock', tally);
  // Middle: the hold-to-revive bar, and what E or X would do here.
  const useBar = h('div', 'usebar', el); const useFill = h('div', 'fill', useBar); const useText = h('div', 'usetext', el);
  const prompt = h('div', 'prompt', el);
  const bossBar = h('div', 'bossbar', el); h('div', 'bossname', bossBar, BOSS_NAME); const bossFill = h('div', 'fill', h('div', 'bossmeter', bossBar));
  // Bottom left: callouts, the squad, health.
  const corner = h('div', 'corner', el);
  const callouts = h('div', 'callouts', corner);
  const squad = h('div', 'squad', corner);
  const hp = h('div', 'hp', corner); const hpText = h('div', 'hptext', hp, 'HP');
  const health = h('div', 'health', hp); const healthFill = h('div', 'fill', health);
  // Bottom right: the blaster's charge, and the scanner on the forearm.
  const gear = h('div', 'gear', el);
  const ammo = h('div', 'ammo', gear);
  const scan = h('div', 'scanner', gear); h('i', 'ring', scan); h('i', 'dial', scan); h('span', '', scan, 'SCAN');
  let hitUntil = 0, hurtUntil = 0, stunUntil = 0, recallUntil = 0, brushAt = -1e9, squadKey = null, linesKey = '', armed = false, scanKey = '';
  const hurts = [], lines = [];
  const say = (text, now) => { if (!text) return; lines.push({ text, until: now + LINE_FOR }); if (lines.length > 4) lines.shift(); };

  return {
    el,
    get armed() { return armed; },
    event(ev, field) {
      const now = performance.now(), pl = field?.player;
      switch (ev.type) {
        case 'boltHitEntity': if (ev.owner && ev.owner === pl) { hitUntil = now + 140; if (now > stunUntil) restart(hit, 'pop'); } break;
        case 'stunned': if (ev.byPlayer) { stunUntil = now + 480; restart(hit, 'stunpop'); } break;
        case 'hurt':
          if (ev.target === pl) {
            hurtUntil = now + 300;
            const from = ev.from, p = pl.pos;
            if (from && Math.hypot(from.x - p.x, from.z - p.z) > 0.8) { hurts.push({ from, until: now + 1100 }); if (hurts.length > dmg.length) hurts.shift(); }
          }
          break;
        case 'recalled': recallUntil = now + 900; hurts.length = 0; hurtUntil = 0; say(calloutOf(ev), now); break;
        case 'bystanderBrushed': if (now - brushAt > BRUSH_EVERY) { brushAt = now; say(calloutOf(ev), now); } break;
        case 'dryFire': ammo.classList.remove('dry'); void ammo.offsetWidth; ammo.classList.add('dry'); break;
        default: say(calloutOf(ev), now);
      }
    },
    update(field, view = {}) {
      const now = performance.now(), p = field.player;
      armed = field.state === 'fight' || !!field.allowFire;
      el.classList.toggle('armed', armed);
      // The crosshair: a "+" whose arms stand off further the faster you move.
      cross.style.setProperty('--gap', `${crosshairGap(p).toFixed(1)}px`);
      cross.classList.toggle('ads', !!p.ads);
      hit.style.opacity = now < hitUntil || now < stunUntil ? 1 : 0;
      hit.classList.toggle('stun', now < stunUntil);
      dmg.forEach((d, i) => {
        const k = hurts[i];
        d.style.opacity = k && k.until > now ? Math.min(1, (k.until - now) / 450) : 0;
        if (k && k.until > now) d.style.transform = `rotate(${hurtAngle(k.from, p.pos, p.yaw)}rad)`;
      });
      const frac = Math.max(0, p.hp / p.maxHp);
      vignette.style.opacity = Math.max(now < hurtUntil ? 0.6 : 0, (1 - frac) * 0.7);
      recallFlash.style.opacity = now < recallUntil ? (recallUntil - now) / 900 : 0;
      healthFill.style.width = `${frac * 100}%`;
      hp.classList.toggle('mid', frac <= 0.6 && frac > 0.3);
      hp.classList.toggle('low', frac <= 0.3);
      hp.classList.toggle('mending', frac < 1 && field.time - p.lastHit > 4);
      set(hpText, `HP ${Math.max(0, Math.ceil(p.hp))}`);

      const act = ACT_NAMES[view.act] ?? '';
      set(actEl, act);
      set(objText, view.objective ?? '');
      objective.style.display = view.objective ? '' : 'none';
      set(foundEl, view.load != null ? overloadText(view.found, view.of, view.load) : foundText(view.found, view.of));
      foundEl.classList.toggle('load', view.load != null);
      const clock = clockOf(view.time, view.par);
      set(clockEl, clock ? clock.text : '');
      clockEl.classList.toggle('over', !!clock?.over);
      tally.style.display = view.of || clock ? '' : 'none';

      const u = field.use;
      useBar.style.display = u ? 'block' : 'none';
      useText.style.display = u || field.useHint ? 'block' : 'none';
      if (u) { useFill.style.width = `${Math.min(1, u.progress) * 100}%`; set(useText, u.label); }
      else if (field.useHint) set(useText, field.useHint);
      const pr = !u && !field.useHint ? view.prompt ?? '' : '';
      set(prompt, pr);
      prompt.style.display = pr ? 'block' : 'none';

      // The squad: SQUAD 6/6 · FOLLOW, a pip each (hollow for one down), and the names of those down.
      const sq = squadSummary(field);
      const key = sq ? `${sq.up}|${sq.mode}|${sq.focus}|${sq.pips.join('')}|${sq.down.join(',')}` : '';
      if (key !== squadKey) {
        squadKey = key;
        squad.textContent = '';
        if (sq) {
          h('span', 'count', squad, `SQUAD ${sq.up}/${sq.total} · ${sq.mode}${sq.focus ? ' · ALL ON ONE' : ''}`);
          const pips = h('span', 'pips', squad);
          for (const up of sq.pips) h('i', up ? '' : 'down', pips);
          if (sq.down.length) h('span', 'down', squad, downLine(sq.down));
        }
      }

      const b = view.boss === undefined ? field.encounter?.boss : view.boss;
      const showBoss = !!(b && b.alive);
      bossBar.style.display = showBoss ? 'block' : 'none';
      if (showBoss) bossFill.style.width = `${Math.max(0, b.hp / b.maxHp) * 100}%`;

      // The blaster's charge shows while it is in hand.
      const a = ammoOf(field.blaster);
      set(ammo, a.text);
      ammo.classList.toggle('low', a.low);
      ammo.classList.toggle('recharging', a.recharging);

      // The scanner: dark at nothing, brighter and ticking faster as something that does not belong nears, steady on top of it.
      const ring = scannerRing(view.scanner?.strength ?? 0), sk = `${ring.opacity.toFixed(2)}|${ring.rate.toFixed(1)}|${ring.steady}`;
      if (sk !== scanKey) {
        scanKey = sk;
        scan.style.setProperty('--k', ring.opacity.toFixed(2));
        scan.style.setProperty('--tick', ring.rate > 0 ? `${(1 / ring.rate).toFixed(3)}s` : '0s');
        scan.classList.toggle('ticking', ring.rate > 0);
        scan.classList.toggle('steady', ring.steady);
        scan.classList.toggle('dark', ring.opacity === 0);
      }

      while (lines.length && lines[0].until < now) lines.shift();
      const lk = lines.map((l) => l.text).join('\n');
      if (lk !== linesKey) {
        linesKey = lk;
        callouts.textContent = '';
        for (const l of lines) h('div', '', callouts, l.text);
      }
    },
    reset() {
      hitUntil = hurtUntil = stunUntil = recallUntil = 0; brushAt = -1e9;
      hurts.length = 0; lines.length = 0; squadKey = null; linesKey = ''; scanKey = '';
      callouts.textContent = '';
      hit.classList.remove('pop', 'stunpop', 'stun');
    },
    dispose() { el.remove(); },
  };
}
