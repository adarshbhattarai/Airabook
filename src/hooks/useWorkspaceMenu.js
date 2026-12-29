import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { prefetchAdministration, workspaceAccessKey, workspaceAccessOptions } from '@/services/enterpriseQueries';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { getActiveWorkspaces, getPreferredWorkspaceId, getWorkspacePath, hasSystemAdminDestination, savePreferredWorkspaceId } from '@/services/workspaceSelection';

/**
 * Workspace destinations come from the shared TanStack Query cache, so opening the menu
 * and switching are instant. Access is revalidated in the background after a switch;
 * WorkspaceContext / AdminRoute redirect if the refreshed profile no longer allows it,
 * and the backend still authorizes every request.
 */
export const useWorkspaceMenu = ({ mode: suppliedMode, account: suppliedAccount } = {}) => {
  const client = useQueryClient();
  const workspace = useWorkspace();
  const mode = suppliedMode || workspace?.mode || 'personal';
  const account = suppliedAccount || workspace?.account;
  const { user } = useAuth();
  const uid = user?.uid;
  const location = useLocation();
  const navigate = useNavigate();
  const access = useQuery({ ...workspaceAccessOptions(uid), enabled: !!uid });
  const profile = access.data ?? null;
  const [busy, setBusy] = useState(null);
  const [selectionError, setSelectionError] = useState('');

  useEffect(() => { setBusy(null); setSelectionError(''); }, [uid]);

  const accounts = getActiveWorkspaces(profile);

  // Called when the menu opens: cached destinations render immediately. Only refetch when
  // stale, and warm the administration data of every workspace the user can switch to.
  const load = () => {
    if (!uid) return;
    setSelectionError('');
    if (access.error && !access.data) {
      void access.refetch();
      return;
    }
    void client.prefetchQuery(workspaceAccessOptions(uid));
    accounts.filter((item) => item.type === 'ENTERPRISE' && item.role)
      .forEach((item) => prefetchAdministration(client, uid, { id: item.id, role: item.role }));
  };

  const enterpriseId = new URLSearchParams(location.search).get('accountId')
    || account?.id || location.state?.account?.id || getPreferredWorkspaceId(uid);
  const current = mode === 'enterprise'
    ? accounts.find((item) => item.type === 'ENTERPRISE' && String(item.id) === String(enterpriseId))
    : mode === 'personal' ? accounts.find((item) => item.type === 'PERSONAL') : null;
  const selectedId = mode === 'admin' ? 'system-admin' : current?.id;
  const currentLabel = mode === 'admin' ? 'Admin dashboard' : mode === 'personal'
    ? 'Personal account' : current?.name || account?.name || 'Enterprise workspace';

  const select = async (id, onSelected) => {
    if (busy || !uid) return;
    setBusy(id);
    setSelectionError('');
    try {
      // Use cached access when we have it; only hit the network on a cold cache.
      const me = client.getQueryData(workspaceAccessKey(uid)) ?? await client.fetchQuery(workspaceAccessOptions(uid));
      if (id === 'system-admin') {
        if (!hasSystemAdminDestination(me)) throw new Error('Your System Admin access is no longer available.');
        onSelected?.();
        if (mode !== 'admin') navigate('/admin/enterprise-approvals');
      } else {
        const authorized = getActiveWorkspaces(me).find((item) => String(item.id) === String(id));
        if (!authorized) throw new Error('This workspace is no longer available. Please choose another.');
        savePreferredWorkspaceId(uid, authorized.id);
        if (authorized.type === 'ENTERPRISE') prefetchAdministration(client, uid, authorized);
        onSelected?.();
        if (String(selectedId) !== String(authorized.id)) navigate(getWorkspacePath(authorized), { state: { account: authorized } });
      }
      // Membership or roles may have changed since the cache was filled.
      void client.invalidateQueries({ queryKey: workspaceAccessKey(uid) });
    } catch (error) {
      setSelectionError(error.message || 'Unable to switch workspace.');
    } finally { setBusy(null); }
  };

  const destinations = [
    ...accounts.filter((item) => item.type === 'ENTERPRISE').map((item) => ({ id: item.id, label: item.name, type: 'ENTERPRISE' })),
    ...accounts.filter((item) => item.type === 'PERSONAL').map((item) => ({ id: item.id, label: 'Personal account', type: 'PERSONAL' })),
    ...(hasSystemAdminDestination(profile) ? [{ id: 'system-admin', label: 'Admin dashboard', type: 'ADMIN' }] : []),
  ];
  const loading = !!uid && access.isPending;
  const error = selectionError || (access.error && !access.data
    ? access.error.message || 'Unable to load workspace access. Please try again.' : '');
  return { load, select, loading, busy, error, destinations, selectedId, currentLabel };
};
