// Where the Journey pauses between chapters. When the ship reaches the end of one of these worlds a card is shown: the gut ends
// with the offer to "Continue: into the blood", the heart with "Continue: up to the brain", and the brain (the last place) with the
// finale, "You travelled the body". Plain data and one function, so the wording is tested.

export const CHAPTER_BREAKS = {
  'large-intestine': {
    title: 'End of the gut',
    text: 'What your body cannot use leaves through the rectum. The nutrients you saw are now in the blood, on their way to the heart. You have learned {learned} of {total} facts so far.',
    continueLabel: 'Continue: into the blood',
    next: 'bloodstream',
  },
  heart: {
    title: 'Out of the heart',
    text: 'The aorta carries your oxygen-rich blood on. Some of it goes up the neck to the brain, which uses about a fifth of all your oxygen. You have learned {learned} of {total} facts so far.',
    continueLabel: 'Continue: up to the brain',
    next: 'carotid',
  },
  brain: {
    title: 'You travelled the body',
    text: 'From the mouth to the stomach and the gut, into the blood, through the heart and up to the brain: you saw how food, blood and signals keep you going. You learned {learned} of {total} facts.',
    continueLabel: null,
    next: null,
    finale: true,
  },
};

/** The card to show when the ride in world `id` ends, or null if the Journey simply carries on into the next world. */
export function chapterCard(id, { learned = 0, total = 0 } = {}) {
  const b = CHAPTER_BREAKS[id];
  if (!b) return null;
  return { title: b.title, text: b.text.replace('{learned}', String(learned)).replace('{total}', String(total)), continueLabel: b.continueLabel, next: b.next, finale: !!b.finale };
}
