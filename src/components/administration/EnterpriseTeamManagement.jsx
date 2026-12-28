import React, { useState } from 'react';
import { Card } from '@/components/ui/card';
import { SkeletonRows } from '@/components/ui/skeleton';
import { NativeSelect } from '@/components/ui/native-select';
import { WorkspaceNotice } from '@/components/workspace/WorkspaceUI';
import { RefreshCw } from 'lucide-react';
import InvitationsList from '@/components/administration/InvitationsList';
import InviteDialog from '@/components/administration/InviteDialog';
import MembersTable from '@/components/administration/MembersTable';
import { actionErrorMessage, label, nameOf } from '@/components/administration/teamDisplay';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, dialogCardClass } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/use-toast';
import {
  createEnterpriseInvitation, getEligibleEnterpriseUsers, removeEnterpriseMember,
  revokeEnterpriseInvitation, updateEnterpriseMemberRole, updateEnterpriseMemberStatus,
} from '@/services/enterpriseOnboardingService';
import { canInviteEnterpriseUsers } from '@/services/enterpriseTeamPolicy';

const teamApi = {
  createEnterpriseInvitation, getEligibleEnterpriseUsers, removeEnterpriseMember,
  revokeEnterpriseInvitation, updateEnterpriseMemberRole, updateEnterpriseMemberStatus,
};

const EnterpriseTeamManagement = ({
  account, actorUserId, members = [], invitations = [], isLoading = false, isRefreshing = false,
  invitationStatus = 'PENDING', isInvitationsLoading = false, onInvitationStatusChange, onRefresh, api = teamApi, inviteRequest,
}) => {
  const { toast } = useToast();
  const [memberFilter, setMemberFilter] = useState('CURRENT');
  const [pendingAction, setPendingAction] = useState(null);
  const [requestedRole, setRequestedRole] = useState('MEMBER');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const canInvite = canInviteEnterpriseUsers(account?.role);
  const shownMembers = members.filter((member) => memberFilter === 'ALL'
    || memberFilter === 'CURRENT' && ['ACTIVE', 'SUSPENDED'].includes(member.status)
    || member.status === memberFilter);

  const openAction = (kind, target) => {
    setError(''); setPendingAction({ kind, target }); setRequestedRole(target.role || 'MEMBER');
  };
  const confirmAction = async () => {
    if (!pendingAction || busy || isLoading || isRefreshing || !account) return;
    const { kind, target } = pendingAction;
    setBusy(true); setError('');
    try {
      if (kind === 'role') await api.updateEnterpriseMemberRole(account.id, target.userId, requestedRole);
      else if (kind === 'remove') await api.removeEnterpriseMember(account.id, target.userId);
      else if (kind === 'revoke') await api.revokeEnterpriseInvitation(target.invitationId);
      else await api.updateEnterpriseMemberStatus(account.id, target.userId, kind === 'suspend' ? 'SUSPENDED' : 'ACTIVE');
      setPendingAction(null);
      toast({ title: 'Workspace access updated', variant: 'appSuccess' });
      onRefresh();
    } catch (mutationError) {
      setError(actionErrorMessage(mutationError));
      setPendingAction(null);
      onRefresh();
    } finally { setBusy(false); }
  };
  const actionTitle = pendingAction && ({ role: 'Change member role', suspend: 'Suspend member', restore: 'Restore member', remove: 'Remove member', revoke: 'Revoke invitation' }[pendingAction.kind]);
  const actionDescription = pendingAction && ({
    role: `Update the workspace permissions for ${nameOf(pendingAction.target)}.`,
    suspend: `Suspend ${nameOf(pendingAction.target)}. They will lose access to this workspace until restored.`,
    restore: `Restore workspace access for ${nameOf(pendingAction.target)}.`,
    remove: `Remove ${nameOf(pendingAction.target)} from this workspace. Rejoining will require a new invitation and acceptance.`,
    revoke: `Revoke the pending invitation for ${pendingAction.target.invitedUserEmail}.`,
  }[pendingAction.kind]);

  return (
    <section aria-label="Team management" className="mt-9">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
        <div><h2 className="text-section text-foreground">Team management</h2><p className="mt-0.5 text-control text-muted-foreground">Manage workspace roles, access, and invitations.</p></div>
        <div className="flex gap-2">
          <Button variant="outline" size="icon" disabled={isLoading || isRefreshing || busy} onClick={onRefresh} aria-label="Refresh team"><RefreshCw className="h-4 w-4" /></Button>
          {canInvite && <InviteDialog key={account.id} account={account} api={api} request={inviteRequest} disabled={isLoading || isRefreshing || busy}
            onConflict={onRefresh} onCreated={() => { setError(''); toast({ title: 'Invitation created', description: 'The recipient can respond from their workspace hub.', variant: 'appSuccess' }); onRefresh(); }} />}
        </div>
      </div>
      {isRefreshing && <p role="status" className="mb-3 text-small text-muted-foreground">Updating team…</p>}
      {error && <WorkspaceNotice role="alert" tone="danger" className="mb-3">{error}</WorkspaceNotice>}
      <div className="mb-3 flex flex-wrap items-center gap-2.5">
        <label htmlFor="enterprise-member-filter" className="text-control text-muted-foreground">Members</label>
        <NativeSelect id="enterprise-member-filter" value={memberFilter} onChange={(event) => setMemberFilter(event.target.value)} className="w-auto max-w-full">
          <option value="CURRENT">Active and suspended</option><option value="ACTIVE">Active</option><option value="SUSPENDED">Suspended</option><option value="REMOVED">Removed</option><option value="ALL">All history</option>
        </NativeSelect>
      </div>
      {isLoading ? <Card className="overflow-hidden"><SkeletonRows label="Loading team…" /></Card>
        : <MembersTable members={shownMembers} account={account} actorUserId={actorUserId} disabled={busy || isRefreshing} openAction={openAction} />}
      {canInvite && <div className="mt-9">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-section text-foreground">Invitations</h3>
          <div className="flex flex-wrap items-center gap-2.5">
            <label htmlFor="enterprise-invitation-filter" className="text-control text-muted-foreground">Invitation status</label>
            <NativeSelect id="enterprise-invitation-filter" value={invitationStatus} disabled={isLoading || isRefreshing || busy} onChange={(event) => onInvitationStatusChange(event.target.value)} className="w-auto max-w-full">
              {['PENDING', 'ACCEPTED', 'DECLINED', 'REVOKED'].map((status) => <option key={status} value={status}>{label(status)}</option>)}
            </NativeSelect>
          </div>
        </div>
        <InvitationsList invitations={invitations} invitationStatus={invitationStatus} isLoading={isLoading} isInvitationsLoading={isInvitationsLoading}
          account={account} disabled={busy || isRefreshing} openAction={openAction} />
      </div>}
      <Dialog open={Boolean(pendingAction)} onOpenChange={(open) => { if (!open && !busy) setPendingAction(null); }}>
        <DialogContent className={`${dialogCardClass} max-w-lg`}>
          <DialogHeader className="!text-left"><DialogTitle>{actionTitle}</DialogTitle><DialogDescription>{actionDescription}</DialogDescription></DialogHeader>
          {pendingAction?.kind === 'role' && <div className="mt-5 space-y-2"><label htmlFor="enterprise-member-role" className="text-control font-medium">New role</label><NativeSelect id="enterprise-member-role" value={requestedRole} disabled={busy || isRefreshing} onChange={(event) => setRequestedRole(event.target.value)}><option value="MEMBER">Member</option><option value="ADMIN">Admin</option></NativeSelect></div>}
          <DialogFooter className="mt-6 gap-2"><Button variant="outline" disabled={busy || isRefreshing} onClick={() => setPendingAction(null)}>Cancel</Button><Button disabled={busy || isLoading || isRefreshing || !account || pendingAction?.kind === 'role' && requestedRole === pendingAction.target.role} onClick={confirmAction}>{busy ? 'Saving…' : 'Confirm'}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </section>
  );
};

export default EnterpriseTeamManagement;
