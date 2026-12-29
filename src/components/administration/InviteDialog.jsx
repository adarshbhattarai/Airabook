import React, { useEffect, useRef, useState } from 'react';
import { Users } from 'lucide-react';
import { actionErrorMessage, label, nameOf } from '@/components/administration/teamDisplay';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, dialogCardClass } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { WorkspaceNotice } from '@/components/workspace/WorkspaceUI';
import { enterpriseInvitableRoles } from '@/services/enterpriseTeamPolicy';

const InviteDialog = ({ account, api, onCreated, onConflict, disabled, request }) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [selected, setSelected] = useState(null);
  const [role, setRole] = useState('MEMBER');
  const [searching, setSearching] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const searchVersion = useRef(0);
  const allowedRoles = enterpriseInvitableRoles(account.role);

  const reset = () => {
    searchVersion.current += 1;
    setQuery(''); setResults(null); setSelected(null); setRole('MEMBER'); setError(''); setSearching(false);
  };
  const changeOpen = (nextOpen) => {
    if (submitting) return;
    reset();
    setOpen(nextOpen);
  };
  // Opened from the search palette.
  useEffect(() => {
    if (!request?.requested || disabled) return;
    request.done();
    changeOpen(true);
  }, [request?.requested, disabled]);
  const search = async (event) => {
    event.preventDefault();
    const version = ++searchVersion.current;
    setSearching(true); setError(''); setSelected(null); setResults(null);
    try {
      const users = await api.getEligibleEnterpriseUsers(account.id, query.trim());
      if (version === searchVersion.current) setResults(users);
    } catch (searchError) {
      if (version === searchVersion.current) setError(searchError.message || 'Unable to find registered users.');
    } finally {
      if (version === searchVersion.current) setSearching(false);
    }
  };
  const send = async () => {
    if (!selected || submitting || !allowedRoles.includes(role)) return;
    setSubmitting(true); setError('');
    try {
      await api.createEnterpriseInvitation(account.id, { userId: selected.userId, role });
      setOpen(false); reset(); onCreated();
    } catch (sendError) {
      setError(actionErrorMessage(sendError));
      if ([403, 404, 409].includes(sendError.status)) {
        setSelected(null); setResults(null); onConflict();
      }
    } finally { setSubmitting(false); }
  };

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <Button disabled={disabled} onClick={() => changeOpen(true)} ><Users aria-hidden="true" className="mr-1.5 h-4 w-4" />Invite user</Button>
      <DialogContent className={`${dialogCardClass} max-w-lg`}>
        <DialogHeader className="!text-left">
          <DialogTitle>Invite a registered user</DialogTitle>
          <DialogDescription>Find a person by their full email or exact display name. They must have signed in to Airabook before you can invite them.</DialogDescription>
        </DialogHeader>
        <form onSubmit={search} className="mt-5 space-y-2">
          <label htmlFor="enterprise-invite-query" className="text-control font-medium">Full email or exact display name</label>
          <div className="flex gap-2">
            <Input id="enterprise-invite-query" autoComplete="off" maxLength={255} required value={query} disabled={submitting}
              onChange={(event) => { searchVersion.current += 1; setSearching(false); setQuery(event.target.value); setSelected(null); setResults(null); setError(''); }}
              className="min-w-0 text-foreground" />
            <Button type="submit" disabled={searching || submitting || !query.trim()} variant="outline">{searching ? 'Searching…' : 'Find'}</Button>
          </div>
        </form>
        {results?.length === 0 && <p role="status" className="mt-4 text-control text-muted-foreground">No eligible user found. Check the exact spelling; existing members and pending invitees are excluded.</p>}
        {results?.length > 0 && <div className="mt-4 max-h-48 space-y-2 overflow-y-auto" aria-label="Eligible users">
          {results.map((person) => <button key={person.userId} type="button" disabled={submitting} aria-pressed={selected?.userId === person.userId}
            onClick={() => setSelected(person)} className={`w-full rounded-card border p-3 text-left ${selected?.userId === person.userId ? 'border-primary bg-accent' : 'border-border hover:bg-accent'}`}>
            <span className="block text-control font-medium">{nameOf(person)}</span><span className="block text-small text-muted-foreground">{person.email}</span>
          </button>)}
        </div>}
        <div className="mt-4 space-y-2">
          <label htmlFor="enterprise-invite-role" className="text-control font-medium">Workspace role</label>
          <NativeSelect id="enterprise-invite-role" value={role} disabled={submitting} onChange={(event) => setRole(event.target.value)}>
            {allowedRoles.map((value) => <option key={value} value={value}>{label(value)}</option>)}
          </NativeSelect>
        </div>
        <p className="mt-3 text-small text-muted-foreground">Workspace access begins only after the recipient accepts in their workspace hub.</p>
        {error && <WorkspaceNotice role="alert" tone="danger" className="mt-3">{error}</WorkspaceNotice>}
        <DialogFooter className="mt-6 gap-2">
          <Button variant="outline" disabled={submitting} onClick={() => changeOpen(false)}>Cancel</Button>
          <Button disabled={submitting || !selected || !allowedRoles.includes(role)} onClick={send}>{submitting ? 'Sending…' : 'Send invitation'}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default InviteDialog;
