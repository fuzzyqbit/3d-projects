// What a docked stop asks of the player, as plain counting. Feed it the events the stop's scene produces; it says how far
// along it is. Events that are not the task's own are ignored, progress never passes 1, and done never goes back.
// A stop nobody has written a task for is finished by either event, so no stop can ever trap the player.

const TASKS = {
  'bacteria-trap': { event: 'cellTrapped', needed: 3 },
  valve: { event: 'valveOpened', needed: 1 },
  'heart-valve': { event: 'valveOpened', needed: 3 }, // red cells pushed up to the tricuspid valve: it opens three times
  'villi-carry': { event: 'nutrientCarried', needed: 4 },
  'synapse-carry': { event: 'transmitterCarried', needed: 4 }, // packets of neurotransmitter sent across the gap: then the signal fires
};
const EVENTS = ['cellTrapped', 'valveOpened', 'nutrientCarried', 'transmitterCarried'];

/** createStopTask(stop) -> {done, progress (0..1), count, needed, feed(event)} */
export function createStopTask(stop) {
  const spec = TASKS[stop?.id] ?? { event: null, needed: 1 };
  let count = 0;
  return {
    get count() { return count; },
    get needed() { return spec.needed; },
    get progress() { return Math.min(1, count / spec.needed); },
    get done() { return count >= spec.needed; },
    feed(event) {
      if (!EVENTS.includes(event)) return;
      if (spec.event && event !== spec.event) return;
      if (count < spec.needed) count++;
    },
  };
}
