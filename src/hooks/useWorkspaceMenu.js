import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { workspaceAccessOptions } from '@/services/enterpriseQueries';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { getCurrentEnterpriseUser } from '@/services/enterpriseOnboardingService';
import { getActiveWorkspaces, getPreferredWorkspaceId, getWorkspacePath, hasSystemAdminDestination, savePreferredWorkspaceId } from '@/services/workspaceSelection';

export const useWorkspaceMenu = ({ mode: suppliedMode, account: suppliedAccount } = {}) => {
  const client = useQueryClient();
  const workspace = useWorkspace();
  const mode = suppliedMode || workspace?.mode || 'personal';
  const account = suppliedAccount || workspace?.account;
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setMenuOpen] = useState(false);
  const [busy, setBusy] = useState(null);
  const [selectionError, setSelectionError] = useState(null);
  const selectionRequest = useRef(null);
  const accessOptions = workspaceAccessOptions(user?.uid);
  const access = useQuery({ ...accessOptions, enabled: open && !!user?.uid });
  const accessDenied = [access.error, selectionError].some((error) => [401, 403, 404].includes(error?.status));
  const profile = accessDenied ? null : access.data;

  useEffect(() => () => selectionRequest.current?.abort(), [user?.uid]);

  const setOpen = (next) => {
    if (next) setSelectionError(null);
    setMenuOpen(next);
  };

  const retry = () => {
    setSelectionError(null);
    void access.refetch();
  };

  const accounts = getActiveWorkspaces(profile);
  const enterpriseId = new URLSearchParams(location.search).get('accountId')
    || account?.id || location.state?.account?.id || getPreferredWorkspaceId(user?.uid);
  const current = mode === 'enterprise'
    ? accounts.find((item) => item.type === 'ENTERPRISE' && String(item.id) === String(enterpriseId))
    : mode === 'personal' ? accounts.find((item) => item.type === 'PERSONAL') : null;
  const selectedId = mode === 'admin' ? 'system-admin' : current?.id;
  const currentLabel = mode === 'admin' ? 'Admin dashboard' : mode === 'personal'
    ? 'Personal account' : current?.name || account?.name || 'Enterprise workspace';

  const select = async (id, onSelected) => {
    if (!user?.uid || selectionRequest.current) return;
    const request = new AbortController();
    selectionRequest.current = request;
    setBusy(id);
    setSelectionError(null);
    try {
      const me = await getCurrentEnterpriseUser({ signal: request.signal });
      if (request.signal.aborted) return;
      // An earlier background refresh could overwrite the selection's permission check.
      await client.cancelQueries({ queryKey: accessOptions.queryKey, exact: true });
      if (request.signal.aborted) return;
      client.setQueryData(accessOptions.queryKey, me);
      if (id === 'system-admin') {
        if (!hasSystemAdminDestination(me)) throw new Error('Your System Admin access is no longer available.');
        onSelected?.();
        if (mode !== 'admin') navigate('/admin/enterprise-approvals');
      } else {
        const authorized = getActiveWorkspaces(me).find((item) => String(item.id) === String(id));
        if (!authorized) throw new Error('This workspace is no longer available. Please choose another.');
        savePreferredWorkspaceId(user?.uid, authorized.id);
        onSelected?.();
        if (String(selectedId) !== String(authorized.id)) navigate(getWorkspacePath(authorized), { state: { account: authorized } });
      }
    } catch (selectionError) {
      if (!request.signal.aborted) setSelectionError(selectionError);
    } finally {
      selectionRequest.current = null;
      if (!request.signal.aborted) setBusy(null);
    }
  };

  const destinations = [
    ...accounts.filter((item) => item.type === 'ENTERPRISE').map((item) => ({ id: item.id, label: item.name, type: 'ENTERPRISE' })),
    ...accounts.filter((item) => item.type === 'PERSONAL').map((item) => ({ id: item.id, label: 'Personal account', type: 'PERSONAL' })),
    ...(hasSystemAdminDestination(profile) ? [{ id: 'system-admin', label: 'Admin dashboard', type: 'ADMIN' }] : []),
  ];
  const error = selectionError || access.error;
  return {
    open, setOpen, retry, select, busy, destinations, selectedId, currentLabel,
    loading: access.isPending,
    error: error && (error.message || 'Unable to load workspace access. Please try again.'),
  };
};
