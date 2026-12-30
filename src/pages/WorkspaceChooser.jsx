import React, { useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { workspaceAccessKey } from '@/services/enterpriseQueries';
import { Button } from '@/components/ui/button';
import { authLinkClass, BrandMark } from '@/components/auth/AuthPage';
import { WorkspaceNotice } from '@/components/workspace/WorkspaceUI';
import { useLocation, useNavigate, Link } from 'react-router-dom';
import { Helmet } from 'react-helmet';
import { Building2, ChevronRight, Loader2, ShieldCheck } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getCurrentEnterpriseUser } from '@/services/enterpriseOnboardingService';
import {
  getActiveWorkspaces, getSafeReturnLocation, getSelectedWorkspaceDestination,
  getWorkspaceLandingPath, hasSystemAdminDestination, savePreferredWorkspaceId,
} from '@/services/workspaceSelection';

const WorkspaceChooser = () => {
  const { user, logout } = useAuth();
  const client = useQueryClient();
  const navigate = useNavigate();
  const location = useLocation();
  const from = location.state?.from;
  const [profile, setProfile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selecting, setSelecting] = useState(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let current = true;
    setLoading(true);
    setProfile(null);
    setError('');
    getCurrentEnterpriseUser().then((me) => {
      if (!current) return;
      if (getWorkspaceLandingPath(me) === '/dashboard') {
        const personal = getActiveWorkspaces(me)[0];
        savePreferredWorkspaceId(user?.uid, personal.id);
        const destination = getSelectedWorkspaceDestination(personal, from);
        navigate(destination, { replace: true, state: destination.state });
      } else setProfile(me);
    }).catch((loadError) => {
      if (current) setError(loadError.message || 'Unable to load your workspaces. Please try again.');
    }).finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [user?.uid, navigate, from, retry]);

  const selectDestination = async (account) => {
    setSelecting(account?.id || 'admin');
    setError('');
    try {
      // Revalidate when choosing: membership or the system role may have changed.
      const me = await getCurrentEnterpriseUser();
      client.setQueryData(workspaceAccessKey(user?.uid), me);
      setProfile(me);
      if (!account) {
        if (!hasSystemAdminDestination(me)) throw new Error('Your System Admin access is no longer available.');
        const safe = getSafeReturnLocation(from);
        navigate(safe && (safe.pathname === '/admin' || safe.pathname.startsWith('/admin/'))
          ? safe : '/admin/enterprise-approvals', { replace: true });
        return;
      }
      const authorized = getActiveWorkspaces(me).find((item) => String(item.id) === String(account.id));
      if (!authorized) throw new Error('This workspace is no longer available. Please choose another.');
      savePreferredWorkspaceId(user?.uid, authorized.id);
      const destination = getSelectedWorkspaceDestination(authorized, from);
      navigate(destination, { replace: true, state: { ...destination.state, account: authorized } });
    } catch (selectionError) {
      setError(selectionError.message || 'Unable to open this workspace. Please try again.');
    } finally { setSelecting(null); }
  };

  const signOut = async () => {
    setSelecting('logout');
    try { await logout(); navigate('/v2/personal-login', { replace: true }); }
    catch (logoutError) { setError(logoutError.message || 'Unable to sign out.'); }
    finally { setSelecting(null); }
  };

  const accounts = getActiveWorkspaces(profile);
  const ordered = [...accounts.filter((account) => account.type === 'ENTERPRISE'),
    ...accounts.filter((account) => account.type === 'PERSONAL')];
  const initials = (user?.displayName || user?.email || 'You').trim().slice(0, 2).toUpperCase();

  return (
    <div className="min-h-screen bg-background px-5 pb-12 pt-[12vh] text-foreground" data-testid="workspace-chooser">
      <Helmet><title>Choose a workspace | Airabook</title></Helmet>
      <section className="mx-auto w-full max-w-[380px]" aria-labelledby="workspace-heading">
        <div className="mb-8 flex flex-col items-center">
          <BrandMark />
          <h1 id="workspace-heading" className="mt-5 text-center text-heading font-semibold leading-8 tracking-[-0.02em]">Choose a workspace</h1>
        </div>
        {loading && <p role="status" className="flex items-center justify-center gap-2 py-10 text-control text-muted-foreground"><Loader2 className="h-5 w-5 animate-spin" />Loading your workspaces…</p>}
        {error && <WorkspaceNotice role="alert" tone="danger" className="mb-5">{error}<button type="button" onClick={() => setRetry((value) => value + 1)} disabled={!!selecting} className="mt-3 block underline underline-offset-4">Try again</button></WorkspaceNotice>}
        {!loading && profile && <>
          <div className="space-y-1 empty:hidden rounded-card border border-border bg-card p-1.5" aria-label="Available destinations">
            {ordered.map((account) => <DestinationRow key={account.id} label={account.type === 'PERSONAL' ? 'Personal account' : account.name}
              disabled={!!selecting} busy={selecting === account.id} onClick={() => selectDestination(account)}
              avatar={account.type === 'PERSONAL' ? initials : <Building2 className="h-4 w-4" />} />)}
            {hasSystemAdminDestination(profile) && <DestinationRow label="Admin dashboard" disabled={!!selecting} busy={selecting === 'admin'}
              onClick={() => selectDestination(null)} avatar={<ShieldCheck className="h-4 w-4" />} />}
          </div>
          {ordered.length === 0 && !hasSystemAdminDestination(profile) && <p className="py-6 text-center text-control text-muted-foreground">No active workspaces are available. Check your invitations or contact your workspace administrator.</p>}
        </>}
        <footer className="mt-8 flex flex-col items-center gap-3 text-small text-muted-foreground">
          <Link to="/v2/workspaces" className={authLinkClass}>Invitations &amp; requests</Link>
          <p className="max-w-full truncate">{user?.email}</p>
          <Button type="button" variant="link" onClick={signOut} disabled={!!selecting} className="h-auto p-0 text-small font-normal text-muted-foreground underline hover:text-foreground">Sign out</Button>
        </footer>
      </section>
    </div>
  );
};

const DestinationRow = ({ label, avatar, onClick, disabled, busy }) => (
  <Button type="button" variant="ghost" onClick={onClick} disabled={disabled} aria-busy={busy}
    className="h-auto min-h-[60px] w-full justify-start gap-3 px-3 py-3 text-left font-normal focus-visible:ring-offset-0">
    <span aria-hidden="true" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-tiny font-semibold text-foreground">{avatar}</span>
    <span className="min-w-0 flex-1 whitespace-normal break-words text-body font-medium">{label}</span>
    {busy ? <Loader2 aria-hidden="true" className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" /> : <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />}
  </Button>
);

export default WorkspaceChooser;
