import React, { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import FactStrip from '@/components/app/FactStrip';
import PageTitle, { PageContent } from '@/components/app/PageTitle';
import { Button } from '@/components/ui/button';
import { WorkspaceNotice } from '@/components/workspace/WorkspaceUI';
import { ArrowUpRight } from 'lucide-react';
import EnterpriseTeamManagement from '@/components/administration/EnterpriseTeamManagement';
import EnterpriseApiKeyDialog from '@/components/administration/EnterpriseApiKeyDialog';
import { useAuth } from '@/context/AuthContext';
import { useDialogRequest } from '@/hooks/useDialogRequest';
import { useWorkspace } from '@/context/WorkspaceContext';
import { getActiveWorkspaces } from '@/services/workspaceSelection';
import { administrationKey, memberQueryOptions, invitationQueryOptions } from '@/services/enterpriseQueries';

const formatRole = (role) => {
  if (!role) return '—';
  return role.charAt(0) + role.slice(1).toLowerCase();
};

const getWebsiteUrl = (website) => {
  if (typeof website !== 'string' || !website.trim()) return null;
  try {
    const url = new URL(website.trim());
    return ['https:', 'http:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
};

const EnterpriseHome = () => {
  const { user } = useAuth();
  const workspace = useWorkspace();
  const client = useQueryClient();
  const account = workspace.account;
  const inviteRequest = useDialogRequest('invite');
  const websiteUrl = getWebsiteUrl(account?.website);
  const [invitationStatus, setInvitationStatus] = useState('PENDING');
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState('');
  const enabled = !!account && !workspace.loading && !workspace.error;
  const canInvite = ['OWNER', 'ADMIN'].includes(account?.role);
  const memberQuery = useQuery({ ...memberQueryOptions(user?.uid, account), enabled });
  const invitationQuery = useQuery({
    ...invitationQueryOptions(user?.uid, account, invitationStatus), enabled: enabled && canInvite,
  });
  const queryError = memberQuery.error || (canInvite && invitationQuery.error);
  const accessDenied = [401, 403, 404].includes(queryError?.status);
  const members = accessDenied ? [] : memberQuery.data || [];
  const invitations = accessDenied ? [] : invitationQuery.data || [];
  const isLoading = workspace.loading || !account || memberQuery.isPending;
  const loadError = refreshError || workspace.error || queryError?.message;

  const refresh = async () => {
    if (!account || refreshing) return;
    setRefreshing(true);
    setRefreshError('');
    try {
      const root = administrationKey(user?.uid, account.id);
      await client.cancelQueries({ queryKey: root });
      await client.invalidateQueries({ queryKey: root, refetchType: 'none' });
      // Refresh permissions after every mutation/conflict before reloading private data.
      const result = await workspace.refreshAccess();
      const authorized = getActiveWorkspaces(result.data).find((item) => String(item.id) === String(account.id));
      if (!authorized) return;
      await Promise.all([
        client.fetchQuery(memberQueryOptions(user?.uid, authorized)),
        ...(['OWNER', 'ADMIN'].includes(authorized.role)
          ? [client.fetchQuery(invitationQueryOptions(user?.uid, authorized, invitationStatus))] : []),
      ]);
    } catch (error) {
      setRefreshError(error.message || 'Unable to refresh team data.');
    } finally { setRefreshing(false); }
  };

  return (
    <PageContent>
      <PageTitle
        title="Organization Overview"
        description={`${account?.name || 'Loading workspace…'} · Manage your team and account access.`}
        actions={!accessDenied && account && (account.role === 'OWNER' || workspace.actorUser?.systemRole === 'SYSTEM_ADMIN')
          && <EnterpriseApiKeyDialog key={`${user?.uid}:${account.id}`} account={account} />}
      />

      {loadError && <WorkspaceNotice role="alert" tone="danger" className="mb-6">{loadError}<Button variant="outline" className="ml-3" disabled={refreshing} onClick={refresh}>Retry team data</Button></WorkspaceNotice>}

      <section aria-label="Organization metrics">
        <FactStrip facts={[
          { label: 'Workspace', value: account ? account.slug || '—' : null, detail: account ? account.accountStatus || '—' : null },
          { label: 'Website', value: !account ? null : websiteUrl ? (
            <a href={websiteUrl} target="_blank" rel="noopener noreferrer" className="break-all underline-offset-4 hover:underline focus-visible:underline">
              {account.website.trim()}<ArrowUpRight aria-hidden="true" className="ml-1 inline h-3.5 w-3.5 text-muted-foreground" />
            </a>
          ) : '—' },
          { label: 'Team members', value: isLoading ? null : members.filter((member) => member.status === 'ACTIVE').length, detail: 'Active memberships' },
          { label: 'Your role', value: formatRole(accessDenied ? null : account?.role), detail: 'Workspace access' },
        ]} />
      </section>

      <EnterpriseTeamManagement
        account={accessDenied ? null : account}
        actorUserId={workspace.actorUser?.id}
        members={members}
        invitations={invitations}
        isLoading={isLoading}
        isRefreshing={refreshing}
        isInvitationsLoading={canInvite && invitationQuery.isPending}
        invitationStatus={invitationStatus}
        onInvitationStatusChange={setInvitationStatus}
        onRefresh={refresh}
        inviteRequest={inviteRequest}
      />
    </PageContent>
  );
};

export default EnterpriseHome;
