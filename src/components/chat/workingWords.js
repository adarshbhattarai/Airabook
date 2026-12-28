/** Shown one at a time while an answer is being made. Edit this list to change the words. The first one always leads. */
export const WORKING_WORDS = [
  'Thinking',
  'Imagining',
  'Drafting',
  'Sketching',
  'Plotting',
  'Turning pages',
  'Sharpening the pencil',
  'Finding the words',
  'Connecting the dots',
  'Polishing',
];

export const WORD_SECONDS = 3;

/** A random word that is not the one on screen now. */
export const nextWorkingWord = (current, words = WORKING_WORDS, random = Math.random) => {
  const others = words.filter((word) => word !== current);
  return others.length ? others[Math.floor(random() * others.length)] : current;
};
