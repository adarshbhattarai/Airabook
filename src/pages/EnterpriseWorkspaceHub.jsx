import React from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import PageTitle, { PageContent } from '@/components/app/PageTitle';
import { Card } from '@/components/ui/card';
import { SkeletonCardList } from '@/components/ui/skeleton';
import { WorkspaceBadge, WorkspaceNotice } from '@/components/workspace/WorkspaceUI';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Building2, Check, ShieldCheck, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/context/AuthContext';
import {
  acceptEnterpriseInvitation,
  declineEnterpriseInvitation,
} from '@/services/enterpriseOnboardingService';
import {
  workspaceAccessOptions, workspaceAccessKey, myEnterpriseRequestsOptions,
  receivedInvitationsOptions, receivedInvitationsKey,
} from '@/services/enterpriseQueries';
import { getActiveWorkspaces, getWorkspacePath, savePreferredWorkspaceId } from '@/services/workspaceSelection';

const statusLabel = (status) => ({
  SUBMITTED: 'Pending System Admin review',
  UNDER_REVIEW: 'Under review',
  VERIFIED: 'Verification complete',
  APPROVED: 'Approved',
  DECLINED: 'Declined',
  CANCELLED: 'Cancelled',
  PENDING_REVIEW: 'Pending System Admin review',
  ACTIVE: 'Approved',
  PENDING: 'Awaiting your response',
  ACCEPTED: 'Accepted',
  REVOKED: 'Revoked',
}[status] || status || 'Unknown');

const EnterpriseWorkspaceHub = () => {
  const navigate = useNavigate();
  const { toast } = useToast();
  const { user } = useAuth();
  const client = useQueryClient();
  const enabled = !!user?.uid;
  const accessQuery = useQuery({ ...workspaceAccessOptions(user?.uid), enabled });
  const requestsQuery = useQuery({ ...myEnterpriseRequestsOptions(user?.uid), enabled });
  const invitationsQuery = useQuery({ ...receivedInvitationsOptions(user?.uid), enabled });
  const currentUser = accessQuery.data;
  const requests = requestsQuery.data || [];
  const invitations = invitationsQuery.data || [];

  const refreshInvitationAccess = async () => {
    const keys = [workspaceAccessKey(user?.uid), receivedInvitationsKey(user?.uid), ['enterprise-administration', user?.uid]];
    // Cancel pre-mutation reads so an older response cannot replace refreshed data.
    await Promise.all(keys.map((queryKey) => client.cancelQueries({ queryKey })));
    await Promise.all(keys.map((queryKey) => client.invalidateQueries({ queryKey })));
  };
  const response = useMutation({
    mutationFn: ({ invitation, action }) => action === 'accept'
      ? acceptEnterpriseInvitation(invitation.invitationId)
      : declineEnterpriseInvitation(invitation.invitationId),
    onSuccess: async (_, { action }) => {
      toast({
        title: action === 'accept' ? 'Invitation accepted' : 'Invitation declined',
        description: action === 'accept' ? 'The workspace is now available to you.' : 'The invitation was declined.',
        variant: action === 'accept' ? 'appSuccess' : undefined,
      });
      await refreshInvitationAccess();
    },
    onError: async (error) => {
      toast({ title: 'Unable to update invitation', description: error.message, variant: 'destructive' });
      if ([403, 404, 409].includes(error.status)) await refreshInvitationAccess();
    },
  });
  const respondToInvitation = (invitation, action) => {
    if (!response.isPending) response.mutate({ invitation, action });
  };

  const activeAccounts = getActiveWorkspaces(currentUser);

  const openWorkspace = (account) => {
    savePreferredWorkspaceId(user?.uid, account.id);
    navigate(getWorkspacePath(account), { state: { account } });
  };

  return (
    <PageContent>
      <Link to="/dashboard" className="mb-4 inline-flex rounded-[4px] text-control text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">← Dashboard</Link>
      <PageTitle
        title="Your Airabook workspaces"
        description="Use one Personal Account to request, open, and join your approved Enterprise workspaces."
        actions={<Button asChild><Link to="/v2/enterprise-signup"><Building2 className="mr-2 h-4 w-4" />Request workspace</Link></Button>}
      />
      <div className="space-y-8">
          <section>
            <SectionHeading title="Active workspaces" detail="Your Personal workspace and approved Enterprise workspaces" />
            <QueryContent query={accessQuery}>
            {activeAccounts.length === 0 ? (
              <EmptyState text="No approved Enterprise workspaces yet." />
            ) : (
              <div className="grid gap-4 md:grid-cols-2">
                {activeAccounts.map((account) => <WorkspaceCard key={account.id} account={account} onOpen={() => openWorkspace(account)} />)}
              </div>
            )}
            </QueryContent>
          </section>

          <section>
            <SectionHeading title="Your registration requests" detail="System Admin approval status" />
            <QueryContent query={requestsQuery}>
            {requests.length === 0 ? <EmptyState text="You have not submitted an Enterprise registration request." /> : (
              <div className="grid gap-4 md:grid-cols-2">
                {requests.map((request) => <RequestCard key={request.id} request={request} />)}
              </div>
            )}
            </QueryContent>
          </section>

          <section>
            <SectionHeading title="Invitations for you" detail="Accept to join a workspace" />
            <QueryContent query={invitationsQuery}>
            {invitations.length === 0 ? <EmptyState text="No pending workspace invitations." /> : (
              <div className="grid gap-4 md:grid-cols-2">
                {invitations.map((invitation) => (
                  <InvitationCard
                    key={invitation.invitationId}
                    invitation={invitation}
                    isResponding={response.isPending}
                    onRespond={respondToInvitation}
                  />
                ))}
              </div>
            )}
            </QueryContent>
          </section>

          {!accessQuery.error && currentUser?.user?.systemRole === 'SYSTEM_ADMIN' && (
            <section aria-label="System administration" className="flex flex-wrap items-center justify-between gap-4 rounded-card border border-border bg-card p-5">
              <div><p className="text-body font-semibold text-foreground">System administration</p><p className="mt-0.5 text-control text-muted-foreground">Review Enterprise onboarding requests separately from workspace membership.</p></div>
              <Button onClick={() => navigate('/admin/enterprise-approvals')} variant="outline"><ShieldCheck className="mr-2 h-4 w-4" />Open admin dashboard</Button>
            </section>
          )}
      </div>
    </PageContent>
  );
};

// A failed read must not appear as an empty list. Background network errors
// retain cached content; authorization failures hide it until access is restored.
const QueryContent = ({ query, children }) => {
  const denied = [401, 403, 404].includes(query.error?.status);
  return <>
    {query.error && <WorkspaceNotice role="alert" tone="danger" className="mb-3">
      {query.error.message || 'Unable to load workspace information.'}
      <Button variant="outline" className="ml-3" disabled={query.isFetching} onClick={() => query.refetch()}>Retry</Button>
    </WorkspaceNotice>}
    {query.isPending && <SkeletonCardList label="Loading workspace access…" />}
    {!denied && query.data !== undefined && children}
  </>;
};

const SectionHeading = ({ title, detail }) => (
  <div className="mb-3"><h2 className="text-section text-foreground">{title}</h2><p className="text-small text-muted-foreground">{detail}</p></div>
);

const EmptyState = ({ text }) => <Card className="border-dashed px-5 py-7 text-center text-control text-muted-foreground shadow-none">{text}</Card>;

const CardTitle = ({ title, detail }) => (
  <div className="min-w-0 flex-1">
    <p className="break-words text-body font-semibold text-foreground">{title}</p>
    <p className="break-words text-small text-muted-foreground">{detail}</p>
  </div>
);

const WorkspaceCard = ({ account, onOpen }) => (
  <Card as="article" className="flex items-center justify-between gap-4 p-4">
    <div className="min-w-0 flex-1">
      <CardTitle title={account.name} detail={`${account.type === 'ENTERPRISE' ? `${account.slug}.airabook.com` : 'Personal workspace'} · ${account.role}`} />
      <WorkspaceBadge status={account.accountStatus} className="mt-2.5 rounded-control">{statusLabel(account.accountStatus)}</WorkspaceBadge>
    </div>
    <Button onClick={onOpen} variant="outline" className="shrink-0">Open <ArrowRight className="ml-2 h-4 w-4" /></Button>
  </Card>
);

const RequestCard = ({ request }) => (
  <Card as="article" className="p-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <CardTitle title={request.proposedAccountName} detail={`${request.requestedSlug}.airabook.com`} />
      <WorkspaceBadge status={request.status} className="rounded-control">{statusLabel(request.status)}</WorkspaceBadge>
    </div>
    {request.decisionReason && <p className="mt-3 text-control text-muted-foreground">{request.decisionReason}</p>}
  </Card>
);

const InvitationCard = ({ invitation, isResponding, onRespond }) => (
  <Card as="article" className="p-4">
    <CardTitle title={invitation.accountName} detail={`Invited by ${invitation.invitedByDisplayName || 'a workspace administrator'} · ${invitation.role}`} />
    <div className="mt-4 flex gap-2">
      <Button disabled={isResponding} onClick={() => onRespond(invitation, 'accept')}><Check className="mr-2 h-4 w-4" />Accept</Button>
      <Button disabled={isResponding} onClick={() => onRespond(invitation, 'decline')} variant="outline"><X className="mr-2 h-4 w-4" />Decline</Button>
    </div>
  </Card>
);

export default EnterpriseWorkspaceHub;
