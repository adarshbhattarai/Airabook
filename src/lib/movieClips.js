/** Helpers of the Movies page: clip states, titles and links. */

const CLIP_STATUS = {
  QUEUED: { label: 'Queued', tone: 'active' },
  GENERATING: { label: 'Generating', tone: 'active' },
  DRAFTING: { label: 'Drafting', tone: 'active' },
  READY_REVIEW: { label: 'Ready to review', tone: 'waiting' },
  READY_RENDER: { label: 'Ready to render', tone: 'waiting' },
  RENDERING: { label: 'Rendering', tone: 'active' },
  COMPLETED: { label: 'Completed', tone: 'done' },
  FAILED: { label: 'Failed', tone: 'error' },
};

/** The word and tone shown for the state of a page clip. */
export const clipStatus = (status) => CLIP_STATUS[status] || { label: status, tone: 'idle' };

export const activeClipStatus = (status) => ['QUEUED', 'GENERATING', 'DRAFTING', 'RENDERING'].includes(status);
export const isDirectClip = (job) => Boolean(job?.model && job.model !== 'manim');

export const directClipTitles = {
  QUEUED: 'Video queued',
  GENERATING: 'Generating your video',
  COMPLETED: 'Video ready',
  FAILED: 'Video generation failed',
};

export const stripHtml = (value = '') => String(value).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();

export const normalizeBooks = (appUser) => {
  if (!appUser) return [];
  return (appUser.accessibleBookIds || []).map((item) => {
    if (typeof item === 'string') {
      return { bookId: item, title: 'Untitled Book', coverImage: null };
    }

    return {
      ...item,
      bookId: item.bookId,
      title: item.title || item.babyName || 'Untitled Book',
      coverImage: item.coverImage || item.coverImageUrl || null,
    };
  }).filter((item) => item.bookId);
};

export const normalizeVideoErrorMessage = (message, fallback) => {
  if (!message) return fallback;
  if (/expected pattern/i.test(message) || /failed to construct 'url'/i.test(message) || /invalid url/i.test(message)) {
    return 'Movies could not reach the video service. Refresh the page and verify the Spring API URL configuration.';
  }
  return message;
};

export const mergeJob = (jobs, nextJob) => {
  if (!nextJob?.jobId) return jobs;
  const existingIndex = jobs.findIndex((job) => job.jobId === nextJob.jobId);
  if (existingIndex === -1) return [nextJob, ...jobs];

  const nextJobs = [...jobs];
  nextJobs[existingIndex] = nextJob;
  return nextJobs;
};

export const getPageTitle = (page = {}) => (
  page.title
  || page.pageTitle
  || page.shortNote
  || stripHtml(page.note).slice(0, 72)
  || 'Untitled page'
);

export const buildPagePath = ({ bookId, chapterId, pageId }) => {
  if (!bookId) return '/books';
  const params = new URLSearchParams();
  if (chapterId) params.set('chapter', chapterId);
  if (pageId) params.set('page', pageId);
  const queryString = params.toString();
  return `/book/${bookId}${queryString ? `?${queryString}` : ''}`;
};

export const latestJobsByPage = (jobs) => {
  const byPage = new Map();
  for (const job of jobs) {
    if (job?.pageId && !byPage.has(job.pageId)) byPage.set(job.pageId, job);
  }
  return byPage;
};

/** A button that picks one of several options, such as the book or the kind of video. */
export const choiceClass = (selected) => [
  'rounded-control border px-3 py-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
  selected ? 'border-primary bg-selected' : 'border-border hover:bg-accent',
].join(' ');
