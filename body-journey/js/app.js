// The app: the hub and the game modes, with no drawing of its own (the hub's buttons are ui/hub.js; modes draw into the
// scene they are handed). A mode is registered with registerMode(name, startFn); startFn(env) returns {update(dt, now),
// dispose()} and may call env.exit() to go back to the hub. Journey and Body Defenders register themselves in main.js (a mode
// that is not registered shows on the hub as "coming soon").

export const HUB_MODES = ['journey', 'defenders'];

/** Modes registered at module load (by journey and, later, Body Defenders); main hands this to createApp. */
export const sharedModes = new Map();
export function registerMode(name, start) { sharedModes.set(name, start); }

/** createApp({ui, env, backdrop, registry}): ui {showHub(list), hideHub()}; env is passed to every mode; backdrop {update(dt, now)} runs behind the hub. */
export function createApp({ ui, env = {}, backdrop = null, registry = new Map() } = {}) {
  let runtime = null, name = null, lastEnv = null;

  function showHub() {
    const names = [...HUB_MODES, ...[...registry.keys()].filter((n) => !HUB_MODES.includes(n))];
    ui.showHub(names.map((n) => ({ name: n, ready: registry.has(n) })));
  }
  function stop() {
    const r = runtime;
    runtime = null; name = null;
    try { r?.dispose?.(); } catch (e) { console.error('mode dispose failed', e); }
  }
  const api = {
    registerMode(n, start) { registry.set(n, start); },
    modes() { return [...registry.keys()]; },
    current() { return name; },
    /** The running mode's object (for debugging and tests), or null in the hub. */
    get running() { return runtime; },
    get lastEnv() { return lastEnv; },
    showHub,
    /** Start a mode; `options` (the hub's organ picker uses {organ}) arrive in the mode as env.options. */
    startMode(n, options = {}) {
      const start = registry.get(n);
      if (!start) return false;
      stop();
      ui.hideHub();
      const me = { ...env, options };
      let mine = null;
      me.exit = () => { if (runtime === mine && mine !== null) { stop(); showHub(); } };
      lastEnv = me;
      try {
        mine = start(me);
        runtime = mine; name = n;
      } catch (e) {
        console.error(`mode ${n} failed to start`, e);
        runtime = null; name = null;
        showHub();
        return false;
      }
      return true;
    },
    update(dt, now) {
      if (runtime) runtime.update(dt, now);
      else backdrop?.update(dt, now);
    },
  };
  return api;
}
