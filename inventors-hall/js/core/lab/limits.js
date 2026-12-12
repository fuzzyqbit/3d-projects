// What the tools on hand allow: the coldest and hottest the bench can go, and how far it can squeeze or pump.

export function limitsFor(data, toolIds) {
  const owned = new Set(toolIds.filter(id => Object.hasOwn(data.tools, id)));
  const limits = { coldest: 20, hottest: 20, maxAtm: 1, minAtm: 1 };
  for (const id of owned) {
    const tool = data.tools[id];
    if ((tool.needs ?? []).some(need => !owned.has(need))) continue;   // a tool works only with what it needs
    if (tool.coldest != null) limits.coldest = Math.min(limits.coldest, tool.coldest);
    if (tool.hottest != null) limits.hottest = Math.max(limits.hottest, tool.hottest);
    if (tool.maxAtm != null) limits.maxAtm = Math.max(limits.maxAtm, tool.maxAtm);
    if (tool.minAtm != null) limits.minAtm = Math.min(limits.minAtm, tool.minAtm);
  }
  return limits;
}
