// Part definitions for the solver, the hands and the recogniser, read straight from
// docs/data/parts.json: each part's `mech` block (made by tools/build-content.mjs from the
// catalogue's and research's numbers) becomes a definition in the shape the fixtures have.
//
//   mechDefs(partsOrContent, extra?) -> { [defId]: def }
//     partsOrContent: parts.json's object, its `parts` array, or loadContent()'s result.
//     A part with store sizes also gives "<id>@<size>" (a 24-cog wooden gear is
//     "spur-gear-wood@24"). `extra` adds definitions of its own ({key: mech, ...}), for a
//     guided invention's parts sized by their research (guide.js).
//   defFromMech(id, mech, record?) -> def
//
// A def keeps the catalogue id as `id` (and in `catalogueIds`, with `like`), so the recogniser
// matches the catalogue's machine roles whatever key the def is stored under.

export function defFromMech(id, mech, record = null) {
  const { variants, src, ...m } = mech;
  const like = m.like ?? record?.like ?? null;
  return {
    ...m,
    id,
    name: record?.name ?? m.name ?? id,
    catalogueIds: [id, ...(like ? [like] : [])],
    like,
    src,
  };
}

export function mechDefs(source, extra = {}) {
  const parts = Array.isArray(source) ? source : source?.parts ?? [];
  const out = {};
  for (const rec of parts) {
    if (!rec?.mech) continue;
    out[rec.id] = defFromMech(rec.id, rec.mech, rec);
    for (const [name, v] of Object.entries(rec.mech.variants || {})) {
      out[`${rec.id}@${name}`] = { ...defFromMech(rec.id, v, rec), name: `${rec.name} (${name})`, variant: name };
    }
  }
  for (const [key, e] of Object.entries(extra)) {
    const rec = parts.find((p) => p.id === e.id) || null;
    out[key] = { ...defFromMech(e.id, e.mech, rec), ...(e.name ? { name: e.name } : {}) };
  }
  return out;
}
