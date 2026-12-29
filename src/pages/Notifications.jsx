import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, Check, X } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { EmptyState, LoadingState } from '@/components/app/PageStates';
import PageTitle, { PageContent } from '@/components/app/PageTitle';
import { Button } from '@/components/ui/button';
import { NativeSelect } from '@/components/ui/native-select';
import { collabApi, getCallableErrorMessage } from '@/services/collabApi';
import { useToast } from '@/components/ui/use-toast';

const PAGE_SIZE = 25;

const formatDateTime = (value) => {
  if (!value) return 'Unknown time';
  try {
    return new Date(value).toLocaleString();
  } catch (_) {
    return 'Unknown time';
  }
};

const Invitation = ({ item, busy, onAction }) => (
  <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
    <div className="min-w-0 flex-1 basis-64">
      <p className="break-words text-body font-medium text-foreground">{item.ownerName || 'Book owner'} invited you to co-author</p>
      <p className="mt-0.5 break-words text-control text-muted-foreground">
        Book: <span className="text-foreground">{item.bookTitle || 'Untitled Book'}</span>
      </p>
      <p className="mt-0.5 text-small text-muted-foreground">Received {formatDateTime(item.createdAt)}</p>
    </div>
    <div className="flex items-center gap-2">
      <Button variant="outline" size="sm" className="gap-1" disabled={busy} onClick={() => onAction(item.inviteId, 'decline')}>
        <X className="h-3.5 w-3.5" />
        Decline
      </Button>
      <Button size="sm" className="gap-1" disabled={busy} onClick={() => onAction(item.inviteId, 'accept')}>
        <Check className="h-3.5 w-3.5" />
        Accept
      </Button>
    </div>
  </li>
);

const Notifications = () => {
  const { appUser } = useAuth();
  const { toast } = useToast();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextCursor, setNextCursor] = useState(null);
  const [typeFilter, setTypeFilter] = useState('all');
  const [bookFilter, setBookFilter] = useState('all');
  const [actingInviteId, setActingInviteId] = useState(null);

  const books = useMemo(() => {
    const source = Array.isArray(appUser?.accessibleBookIds) ? appUser.accessibleBookIds : [];
    return source
      .map((entry) => {
        if (typeof entry === 'string') {
          return { id: entry, title: 'Untitled Book' };
        }
        return { id: entry.bookId, title: entry.title || 'Untitled Book' };
      })
      .filter((entry) => !!entry.id);
  }, [appUser?.accessibleBookIds]);

  const loadNotifications = useCallback(async ({ reset = false, cursorId = null } = {}) => {
    if (reset) {
      setLoading(true);
    } else {
      setLoadingMore(true);
    }

    try {
      const payload = {
        pageSize: PAGE_SIZE,
        ...(reset || !cursorId ? {} : { cursorId }),
        ...(typeFilter === 'all' ? {} : { type: typeFilter }),
        ...(bookFilter === 'all' ? {} : { bookId: bookFilter }),
      };
      const result = await collabApi.listNotifications(payload);
      const notifications = Array.isArray(result?.notifications) ? result.notifications : [];
      setItems((prev) => (reset ? notifications : [...prev, ...notifications]));
      setNextCursor(result?.nextCursor || null);
    } catch (error) {
      toast({
        title: 'Notifications',
        description: getCallableErrorMessage(error, 'Failed to load notifications.'),
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
      setLoadingMore(false);
    }
  }, [bookFilter, toast, typeFilter]);

  useEffect(() => {
    setNextCursor(null);
    loadNotifications({ reset: true, cursorId: null });
  }, [typeFilter, bookFilter, loadNotifications]);

  const handleAction = async (inviteId, action) => {
    setActingInviteId(inviteId);
    try {
      await collabApi.respondCoAuthorInvite({ inviteId, action });
      setItems((prev) => prev.filter((item) => item.inviteId !== inviteId));
      toast({
        title: action === 'accept' ? 'Invite accepted' : 'Invite declined',
      });
    } catch (error) {
      toast({
        title: 'Action failed',
        description: getCallableErrorMessage(error, 'Could not update invitation.'),
        variant: 'destructive',
      });
    } finally {
      setActingInviteId(null);
    }
  };

  return (
    <PageContent>
      <PageTitle
        title="Notifications"
        description="Review collaboration requests and updates."
        actions={(
          <>
            <NativeSelect aria-label="Type" className="w-40 sm:w-44" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
              <option value="all">All types</option>
              <option value="coauthor_invite">Co-author invites</option>
            </NativeSelect>
            <NativeSelect aria-label="Book" className="w-40 sm:w-44" value={bookFilter} onChange={(e) => setBookFilter(e.target.value)}>
              <option value="all">All books</option>
              {books.map((book) => (
                <option key={book.id} value={book.id}>{book.title}</option>
              ))}
            </NativeSelect>
          </>
        )}
      />

      {loading ? (
        <LoadingState label="Loading notifications..." />
      ) : items.length === 0 ? (
        <EmptyState icon={Bell} title="No notifications" description="You are all caught up." />
      ) : (
        <ul className="divide-y divide-border border-y border-border">
          {items.map((item) => (
            <Invitation key={item.id} item={item} busy={actingInviteId === item.inviteId} onAction={handleAction} />
          ))}
        </ul>
      )}

      {nextCursor && !loading && (
        <div className="mt-6 flex justify-center">
          <Button
            variant="outline"
            onClick={() => loadNotifications({ reset: false, cursorId: nextCursor })}
            disabled={loadingMore}
          >
            {loadingMore ? 'Loading...' : 'Load more'}
          </Button>
        </div>
      )}
    </PageContent>
  );
};

export default Notifications;
