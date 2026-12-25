// Words, prices and requests for the video pages. The states come from the Spring movies API.

const ACTIVE = ['PLANNING', 'RENDERING', 'STITCHING'];
const EDITABLE = ['AWAITING_APPROVAL', 'NEEDS_ATTENTION', 'CLIPS_READY', 'COMPLETED'];

export const isMovieActive = (movie) => ACTIVE.includes(movie?.status);
export const isMovieEditable = (movie) => EDITABLE.includes(movie?.status);
export const movieUrl = (bookId, movieId) => (
  `/movies/${encodeURIComponent(bookId)}/${encodeURIComponent(movieId)}`
);
/** The same page with the timeline of a finished movie open. */
export const movieEditUrl = (bookId, movieId) => `${movieUrl(bookId, movieId)}?edit=1`;

const STATUS = {
  PLANNING: ['Planning', 'active'],
  PLAN_FAILED: ['Plan failed', 'error'],
  AWAITING_APPROVAL: ['Needs your approval', 'waiting'],
  RENDERING: ['Making clips', 'active'],
  NEEDS_ATTENTION: ['A clip needs attention', 'error'],
  CLIPS_READY: ['Clips ready', 'waiting'],
  STITCHING: ['Joining', 'active'],
  COMPLETED: ['Ready', 'done'],
  CANCELLED: ['Cancelled', 'idle'],
};

export const movieStatus = (status) => {
  const [label, tone] = STATUS[status] || [status || 'Unknown', 'idle'];
  return { label, tone };
};

const KINDS = {
  TITLE: 'Title card',
  STILL: 'Image',
  MANIM_CLIP: 'Animated',
  VEO_CLIP: 'Cinematic',
};
export const itemKind = (kind) => KINDS[kind] || kind;
/** The look the planner chose for a clip, in words. `styles` comes from the formats call. */
export const styleLabel = (item, styles) => (
  item?.style ? styles?.find((style) => style.id === item.style)?.label || null : null
);
export const isClip = (item) => item?.kind === 'MANIM_CLIP' || item?.kind === 'VEO_CLIP';

const ITEM_STATUS = {
  PLANNED: ['Not made yet', 'idle'],
  RENDERING: ['Rendering', 'active'],
  READY: ['Done', 'done'],
  FAILED: ['Failed', 'error'],
};

export const itemStatus = (item) => {
  const [label, tone] = ITEM_STATUS[item.status] || [item.status, 'idle'];
  return { label, tone };
};

const ERRORS = {
  MOVIE_PLAN_FAILED: 'The planner stopped before it finished. Nothing was charged.',
  MOVIE_NO_PAGES: 'The chosen pages have no text to make a video from. Add some text and try again.',
  MOVIE_BUDGET_REACHED: 'This clip would pass your spending limit. Raise the limit or remove the clip.',
  INSUFFICIENT_CREDITS: 'You do not have enough credits for this.',
  BILLING_REQUIRED: 'You need credits for this.',
  NARRATION_FAILED: 'The voice could not be recorded. Your clips are safe. Try joining again.',
  STITCH_FAILED: 'The video could not be joined. Your clips are safe. Try again.',
  STITCH_TIMEOUT: 'Joining took too long. Your clips are safe. Try again.',
  MOVIE_TOO_LONG: 'The video is longer than 15 minutes. Remove or trim a few clips.',
  ITEM_UNREADABLE: 'The file of this part could not be read. Remove it or use another clip.',
  CLIP_TIMEOUT: 'The clip took too long. Try it again or remove it.',
};

/** Plain words for the reason a movie or one of its items stopped. */
export const movieErrorText = (code, fallback = 'Something went wrong. Try again.') => (
  code ? ERRORS[code] || fallback : ''
);

const WARNINGS = {
  QUOTE_ABOVE_LIMIT: 'The price is above the limit you set, so nothing has started.',
  INSUFFICIENT_CREDITS: 'Your credits do not cover this plan, so nothing has started.',
  LENGTH_OUTSIDE_RANGE: 'The plan is shorter or longer than you asked for.',
};
export const movieWarnings = (movie) => [...new Set(movie?.warnings || [])]
  .map((code) => WARNINGS[code]).filter(Boolean);

export const formatDuration = (ms) => {
  const seconds = Math.max(0, Math.round((Number(ms) || 0) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
};

export const formatCredits = (credits) => (Number(credits) || 0).toLocaleString('en-US');

/** How long an item plays, after trimming. */
export const itemDuration = (item) => {
  const end = item.trimEndMs ?? item.durationMs ?? 0;
  return Math.max(0, end - (item.trimStartMs ?? 0));
};

const plural = (count, noun) => `${count} ${noun}${count === 1 ? '' : 's'}`;

export const itemPages = (item) => {
  const count = item.pageIds?.length || (item.pageId ? 1 : 0);
  return count > 1 ? plural(count, 'page') : '';
};

export const defaultMovieOptions = (formats, outputId) => {
  const output = formats.outputTypes.find((type) => type.id === outputId) || formats.outputTypes[0];
  return {
    outputType: output.id,
    aspect: output.aspects[0],
    targetSeconds: output.defaultSeconds,
    veoClips: formats.veoAvailable ? output.veoClips.defaultCount : 0,
    manimClips: output.manimClips.defaultCount,
  };
};

/** The most the plan is likely to cost, from the server's rates. The quote on the plan is the exact price. */
export const estimateCredits = (formats, options) => (
  options.veoClips * (formats.creditsPerVeoClip || 0)
  + options.manimClips * (formats.creditsPerManimClip || 0)
  + (options.narration ? Math.ceil((options.targetSeconds / 60) * (formats.creditsPerNarratedMinute || 0)) : 0)
);

export const createMovieRequest = (bookId, options) => ({
  bookId,
  outputType: options.outputType,
  format: options.format,
  source: { kind: 'BOOK', chapterIds: options.chapterIds },
  targetSeconds: options.targetSeconds,
  aspects: [options.aspect],
  engines: { veoClips: options.veoClips, manimClips: options.manimClips },
  audio: {
    narration: options.narration ? 'AI' : 'NONE',
    clipSound: options.clipSound,
    captions: options.captions,
  },
  review: options.autoRun ? 'AUTO' : 'REVIEW_PLAN',
  ...(options.autoRun ? { maxCredits: options.maxCredits } : {}),
  ...(options.instruction.trim() ? { instruction: options.instruction.trim() } : {}),
});

/** What the timeline call expects for items that are already on it. A trim that is left out would be cleared. */
export const timelineItems = (items) => items.map(({ itemId, trimStartMs, trimEndMs }) => ({
  itemId,
  ...(trimStartMs != null ? { trimStartMs } : {}),
  ...(trimEndMs != null ? { trimEndMs } : {}),
}));

export const moveItem = (items, index, step) => {
  const target = index + step;
  if (target < 0 || target >= items.length) return items;
  const next = [...items];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
};

const QUOTE_LINES = {
  VEO_CLIPS: 'Cinematic clips',
  MANIM_CLIPS: 'Animated clips',
  NARRATION: 'AI narration',
};
export const quoteLine = (line) => (
  `${QUOTE_LINES[line.step] || line.step} · ${line.step === 'NARRATION' ? plural(line.units, 'line') : line.units}`
);

/** A tenth more, because the price of an animated clip is an estimate. Whole numbers, so no rounding error adds a credit. */
export const withMargin = (credits) => credits + Math.ceil(credits / 10);

/** The limit approval would use by default: a tenth above the quote, on top of what is already spent. */
export const defaultSpendingLimit = (movie) => (
  (movie.creditsUsed || 0) + withMargin(movie.quote?.credits || 0)
);

/** The limit to send with a step that costs `credits`, or undefined when the approved one covers it. */
export const raisedLimit = (movie, credits) => {
  const needed = (movie.creditsUsed || 0) + (credits || 0);
  return credits > 0 && needed > (movie.maxCredits || 0) ? needed : undefined;
};

/** The limit that lets a clip run which stopped because it would have passed the approved one. */
export const retryLimit = (movie, item, price) => {
  if (item.errorCode !== 'MOVIE_BUDGET_REACHED') return undefined;
  const waiting = movie.items
    .filter((other) => isClip(other) && ['PLANNED', 'RENDERING'].includes(other.status))
    .reduce((sum, other) => sum + (other.credits || 0), 0);
  const needed = (movie.creditsUsed || 0) + waiting + (movie.stitchCredits || 0) + withMargin(price);
  return Math.max(needed, movie.maxCredits || 0);
};

/** The finished file no longer matches the timeline. */
export const isOutputOutdated = (movie) => (
  Boolean(movie?.output) && movie.output.timelineVersion !== movie.timelineVersion
);

/** Streams and button presses overlap, so an answer that is older than what is shown is dropped. */
export const newerMovie = (current, next) => {
  if (!current || !next || current.movieId !== next.movieId) return next || current;
  return Date.parse(next.updatedAt) < Date.parse(current.updatedAt) ? current : next;
};
