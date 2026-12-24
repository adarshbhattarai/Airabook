/** The backend's error object, or {} for a network failure or a response without one. */
export const testErrorBody = (error) => {
  const body = error?.response?.error;
  return body && typeof body === 'object' ? body : {};
};

export const formatRunTime = (value) => new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })
  .format(new Date(value));

export const runOutcome = (run) => {
  if (run.status === 'QUEUED') return 'Waiting to start';
  if (run.status === 'RUNNING') return `Running ${run.completed} of ${run.total}`;
  return `${run.passed} of ${run.total} passed`;
};
