/** Display helpers for the admin usage page. */

const FEATURE_NAMES = {
  chat: 'Chat',
  planner: 'Book planner',
  website_agent: 'Website chatbot',
  campaign_chat: 'Campaign chat',
  online_research: 'Online research',
  document_translation: 'PDF translation',
  document_titles: 'PDF chapter titles',
  file_search_index: 'File search setup',
  file_search: 'File search',
  page_rewrite: 'Page rewrite',
  rewrite: 'Rewrite',
  page_draft: 'Chapter ideas for a new book',
  chapter_suggestions: 'Chapter suggestions',
  book_query: 'Questions about a book',
  image_generation: 'Images',
  video_generation: 'Video clips',
  movie_planning: 'Movie planning',
  movie_narration: 'Movie narration',
  page_narration: 'Page narration',
  page_music: 'Page music',
  voice_stt: 'Voice to text',
  voice_tts: 'Text to voice',
  ai_text: 'Other AI text',
};

export const featureName = (feature) => FEATURE_NAMES[feature]
  || String(feature || 'unknown').replace(/_/g, ' ').replace(/^./, (first) => first.toUpperCase());

/** Small amounts keep enough digits to tell them from zero. */
export const formatUsd = (value) => {
  const amount = Number(value) || 0;
  if (amount > 0 && amount < 0.0001) return '<$0.0001';
  const digits = amount !== 0 && amount < 1 ? 4 : 2;
  return amount.toLocaleString('en-US', {
    style: 'currency', currency: 'USD', minimumFractionDigits: 2, maximumFractionDigits: digits,
  });
};

export const formatCount = (value) => {
  const count = Number(value) || 0;
  return count.toLocaleString('en-US', count >= 100000 ? { notation: 'compact', maximumFractionDigits: 1 } : {});
};

export const formatBytes = (value) => {
  let size = Number(value) || 0;
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  return `${unit === 0 ? size : size.toFixed(1)} ${units[unit]}`;
};

/** Days are UTC dates (YYYY-MM-DD), so they must not shift with the viewer's time zone. */
export const formatDay = (day) => new Date(`${day}T00:00:00Z`)
  .toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

/** The last `days` UTC days, today included. */
export const lastDays = (days, now = new Date()) => {
  const to = now.toISOString().slice(0, 10);
  const start = new Date(`${to}T00:00:00Z`);
  start.setUTCDate(start.getUTCDate() - (days - 1));
  return { from: start.toISOString().slice(0, 10), to };
};

/** A round axis maximum at or above `value`, split in two steps. */
export const axisTicks = (value) => {
  if (!(value > 0)) return [0, 1];
  const power = 10 ** Math.floor(Math.log10(value));
  const max = [1, 2, 4, 5, 10].map((step) => step * power).find((step) => step >= value * 0.9999);
  return [0, max / 2, max];
};
