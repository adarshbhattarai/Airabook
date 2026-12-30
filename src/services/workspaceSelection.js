const preferenceKey = (firebaseUid) => `airabook:selected-workspace:${firebaseUid}`;

const listeners = new Set();
const notify = () => listeners.forEach((listener) => listener());

/** Runs `listener` after this tab saves or clears the selected workspace. Returns the unsubscribe function. */
export const subscribeToPreferredWorkspace = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const getActiveWorkspaces = (profile) => (profile?.accounts || []).filter((account) => (
  account.accountStatus === 'ACTIVE' && account.membershipStatus === 'ACTIVE'
));

export const getPreferredWorkspaceId = (firebaseUid) => {
  if (!firebaseUid || typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(preferenceKey(firebaseUid));
  } catch {
    return null;
  }
};

export const savePreferredWorkspaceId = (firebaseUid, accountId) => {
  if (!firebaseUid || !accountId || typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(preferenceKey(firebaseUid), String(accountId));
    notify();
  } catch {
    // Workspace preference is optional and must never block navigation.
  }
};

export const clearPreferredWorkspaceId = (firebaseUid) => {
  if (!firebaseUid || typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(preferenceKey(firebaseUid));
    notify();
  } catch {
    // Ignore unavailable browser storage; the preference is not authorization.
  }
};

export const WORKSPACE_CHOOSER_PATH = '/v2/chooseWorkspace';

export const getWorkspacePath = (account) => (
  account?.type === 'ENTERPRISE'
    ? `/v2/enterprise-home?accountId=${encodeURIComponent(account.id)}` : '/dashboard'
);

export const hasSystemAdminDestination = (profile) => profile?.user?.systemRole === 'SYSTEM_ADMIN';

/** A saved preference helps refresh an open workspace, never bypasses the login chooser. */
export const getWorkspaceLandingPath = (profile) => {
  const activeWorkspaces = getActiveWorkspaces(profile);
  if (activeWorkspaces.length === 1 && activeWorkspaces[0].type === 'PERSONAL'
      && !hasSystemAdminDestination(profile)) return '/dashboard';
  return WORKSPACE_CHOOSER_PATH;
};

/** The message a visitor wrote on the home page before signing in. Nothing else of the state is passed on. */
const getPromptState = (from) => {
  const prompt = from?.state?.prompt;
  return typeof prompt === 'string' && prompt.trim() ? { state: { prompt } } : {};
};

export const getSafeReturnLocation = (from) => {
  if (!from || typeof from.pathname !== 'string') return null;
  const { pathname, search = '', hash = '' } = from;
  if (!pathname.startsWith('/') || pathname.startsWith('//') || pathname.includes('\\')) return null;
  if (['/login', '/signup', '/v2/login', '/v2/personal-login', '/v2/personal-signup', '/v2/enterprise-login', WORKSPACE_CHOOSER_PATH].includes(pathname)) {
    return null;
  }
  return { pathname, search: typeof search === 'string' ? search : '', hash: typeof hash === 'string' ? hash : '', ...getPromptState(from) };
};

/** Resume a deep link only inside the destination the user actually chose. */
export const getSelectedWorkspaceDestination = (account, from) => {
  const safe = getSafeReturnLocation(from);
  const personalRoutes = ['/dashboard', '/books', '/book', '/movies', '/notifications', '/media', '/files', '/notes',
    '/create-book', '/baby-journal-preview', '/billing', '/donate', '/settings',
    '/v2/enterprise-signup', '/v2/enterprise-request-pending'];
  const sharedRoute = safe && personalRoutes.some((path) => safe.pathname === path || safe.pathname.startsWith(`${path}/`));
  if (sharedRoute && account.type === 'PERSONAL') {
    const params = new URLSearchParams(safe.search);
    if (!params.has('accountId')) return safe;
    params.delete('accountId');
    return { ...safe, search: params.size ? `?${params}` : '' };
  }
  if (safe && account.type === 'ENTERPRISE'
      && (sharedRoute || ['/v2/enterprise-home', '/v2/enterprise-home/administration', '/v2/enterprise-home/knowledge-base', '/v2/workspaces'].includes(safe.pathname))
      && new URLSearchParams(safe.search).get('accountId') === String(account.id)) return safe;
  const url = new URL(getWorkspacePath(account), 'https://airabook.invalid');
  // Both workspace types open on the dashboard, so the message can still be sent there.
  return { pathname: url.pathname, search: url.search, ...getPromptState(safe) };
};
