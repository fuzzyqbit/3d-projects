// The places the page has built, kept within memory. A world is large (its merged ground, houses,
// fields and people come to tens of megabytes of geometry, and keeping every one built once held
// about 760 MB of heap), so the page keeps only headquarters (always: the way through to everywhere),
// the place you are in and the place you came from, and frees any other (its geometry, materials,
// people and indoor light: the place's dispose()) before building the next. Walking from a world to
// headquarters and back finds it still built; a world freed is built afresh when you go back. A
// place can also be dropped by hand (drop): a mission changes who stands in its world and what
// state it is in, so the page drops the world and the next get() builds it as it now is. Pure: no
// drawing.

/**
 * build(id) -> place ({dispose()}): makes a place. pinned: ids never freed.
 * -> {get(id), has(id), peek(id), ids(), drop(id)}: get(id) makes id the place you are in (the one
 * you were in becomes the one you came from), frees every other place not pinned, then builds id if
 * need be. drop(id) disposes and forgets one place, pinned or not, here or not (the page takes it
 * out of its scene first); true when there was one. The next get(id) builds it afresh.
 */
export function placeCache({ build, pinned = ['hq'] }) {
  const kept = new Map(); // id -> place
  const pin = new Set(pinned);
  let here = null, before = null;
  return {
    get(id) {
      if (id !== here) { before = here; here = id; }
      for (const [k, p] of [...kept]) {
        if (pin.has(k) || k === here || k === before) continue;
        kept.delete(k);
        p?.dispose?.();
      }
      if (!kept.has(id)) kept.set(id, build(id));
      return kept.get(id);
    },
    has: (id) => kept.has(id),
    peek: (id) => kept.get(id),
    ids: () => [...kept.keys()],
    drop(id) {
      if (!kept.has(id)) return false;
      const p = kept.get(id);
      kept.delete(id);
      p?.dispose?.();
      return true;
    },
  };
}
