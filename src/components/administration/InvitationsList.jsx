import React from 'react';
import { label } from '@/components/administration/teamDisplay';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { SkeletonRows } from '@/components/ui/skeleton';
import { canRevokeEnterpriseInvitation } from '@/services/enterpriseTeamPolicy';

/** Invitations with the chosen status. */
const InvitationsList = ({ invitations, invitationStatus, isLoading, isInvitationsLoading, account, disabled, openAction }) => (
  <Card className="overflow-hidden">
    {isInvitationsLoading && <SkeletonRows label="Loading invitations…" rows={2} columns={1} />}
    {!isLoading && !isInvitationsLoading && (invitations.length === 0
      ? <p className="p-6 text-center text-control text-muted-foreground">No {invitationStatus.toLowerCase()} invitations.</p>
      : <ul className="divide-y divide-border">{invitations.map((invitation) => (
        <li key={invitation.invitationId} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2 hover:bg-accent">
          <div className="min-w-0">
            <p className="break-words text-control font-medium text-foreground">{invitation.invitedUserDisplayName || invitation.invitedUserEmail}</p>
            <p className="break-words text-small text-muted-foreground">{invitation.invitedUserEmail} · {label(invitation.role)} · {label(invitation.status)}</p>
          </div>
          {canRevokeEnterpriseInvitation(account.role, invitation) && <Button size="sm" variant="ghost" className="text-muted-foreground hover:text-destructive" disabled={disabled} onClick={() => openAction('revoke', invitation)}>Revoke</Button>}
        </li>
      ))}</ul>)}
  </Card>
);

export default InvitationsList;
