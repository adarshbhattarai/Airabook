export const label = (value) => value ? value[0] + value.slice(1).toLowerCase() : '—';

export const nameOf = (member) => member.displayName || member.email || 'Unnamed member';

export const actionErrorMessage = (error) => error.status === 409
  ? `This change conflicts with the current workspace state. ${error.message || 'Refresh and try again.'}`
  : error.message || 'Unable to update workspace access.';

/** Up to two letters for a member's circle, from the name or the email. */
export const initialsOf = (member) => nameOf(member).split(/[\s@.]+/).filter(Boolean).slice(0, member.displayName ? 2 : 1)
  .map((part) => Array.from(part)[0].toUpperCase()).join('');

export const memberTone = (status) => ({ ACTIVE: 'success', SUSPENDED: 'warning' }[status] || 'neutral');
