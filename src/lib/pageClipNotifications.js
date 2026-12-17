// Page clips run in the background after the Generate dialog closes. These helpers decide which tracked
// jobs have reached a state worth telling the user about.

const IN_PROGRESS = new Set(['QUEUED', 'GENERATING', 'DRAFTING', 'RENDERING']);

/** Statuses where the clip is still being made. */
export const isClipInProgress = (status) => IN_PROGRESS.has(status);

/**
 * Returns the tracked jobs that have finished, each with an outcome:
 * - `ready`: a playable clip (Veo or a rendered Manim clip)
 * - `review`: a Manim draft waiting for review or rendering in Movies
 * - `failed`: the job failed, with its error message when the server gave one
 */
export const settledClipJobs = (trackedJobIds, jobs) => {
  if (!trackedJobIds?.size || !Array.isArray(jobs)) return [];
  const settled = [];
  for (const job of jobs) {
    if (!job?.jobId || !trackedJobIds.has(job.jobId)) continue;
    if (job.status === 'COMPLETED') {
      settled.push({ jobId: job.jobId, outcome: 'ready', job });
    } else if (job.status === 'READY_REVIEW' || job.status === 'READY_RENDER') {
      settled.push({ jobId: job.jobId, outcome: 'review', job });
    } else if (job.status === 'FAILED') {
      settled.push({ jobId: job.jobId, outcome: 'failed', job, error: job.latestError || job.errorMessage || null });
    }
  }
  return settled;
};

/** The Movies link for one page clip. */
export const pageClipMoviesUrl = ({ bookId, chapterId, pageId, jobId }) => {
  const params = new URLSearchParams({ bookId, chapterId, pageId, jobId });
  return `/movies?${params.toString()}`;
};
