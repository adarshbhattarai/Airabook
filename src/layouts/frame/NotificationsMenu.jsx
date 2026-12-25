import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Check, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import EnterpriseOnboardingNotice from '@/components/workspace/EnterpriseOnboardingNotice';
import useNotificationPreview from '@/layouts/frame/useNotificationPreview';
import { cn } from '@/lib/utils';

const formatRelativeTime = (value) => {
  if (!value) return 'just now';
  const ts = typeof value === 'number' ? value : Date.parse(value);
  if (!Number.isFinite(ts)) return 'just now';
  const mins = Math.floor((Date.now() - ts) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
};

const Invitation = ({ item, busy, onAction }) => (
  <div className="space-y-2 px-4 py-3">
    <p className="text-control text-foreground">
      <span className="font-semibold">{item.ownerName || 'Book owner'}</span> invited you to co-author{' '}
      <span className="font-semibold">{item.bookTitle || 'Untitled Book'}</span>.
    </p>
    <div className="flex items-center justify-between">
      <p className="text-tiny text-muted-foreground">{formatRelativeTime(item.createdAt)}</p>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" className="gap-1" disabled={busy} onClick={() => onAction(item.inviteId, 'decline')}>
          <X className="h-3 w-3" />Decline
        </Button>
        <Button size="sm" className="gap-1" disabled={busy} onClick={() => onAction(item.inviteId, 'accept')}>
          <Check className="h-3 w-3" />Accept
        </Button>
      </div>
    </div>
  </div>
);

/**
 * The bell and its panel, used by the desktop and phone headers. With `backdrop`, the first
 * click outside only closes the panel and does not reach the page underneath.
 */
const NotificationsMenu = ({ pageSize, className, backdrop = false }) => {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);
  const {
    pendingInvitesCount, enterpriseRequest, dismissEnterpriseRequest, notificationCount, badgeLabel,
    notificationItems, notificationLoading, actingInviteId, handleNotificationAction,
  } = useNotificationPreview({ open, pageSize });
  const close = () => setOpen(false);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [open]);

  return (
    <div className="relative" ref={menuRef}>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className={cn('relative text-muted-foreground', backdrop && 'z-50', className)}
        aria-label="Notifications"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <Bell className="h-[17px] w-[17px]" />
        {notificationCount > 0 && (
          <span className="absolute left-1/2 top-1/2 ml-px -mt-[15px] h-4 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] font-semibold leading-4 !text-primary-foreground">
            {badgeLabel}
          </span>
        )}
      </Button>

      {open && backdrop && <div aria-hidden="true" className="fixed inset-0 z-40" onClick={close} />}
      {open && (
        <div className="absolute right-0 z-50 mt-2 w-96 max-w-[calc(100vw-5rem)] rounded-card border border-border bg-popover shadow-appCard">
          <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2.5">
            <h3 className="text-control font-semibold text-foreground">Notifications</h3>
            <span className="text-tiny text-muted-foreground">{pendingInvitesCount} pending</span>
          </div>
          <div className="max-h-96 overflow-y-auto">
            <EnterpriseOnboardingNotice onDismiss={dismissEnterpriseRequest} request={enterpriseRequest} onNavigate={close} />
            {notificationLoading ? (
              <div className="px-4 py-8 text-control text-muted-foreground">Loading notifications...</div>
            ) : notificationItems.length === 0 && !enterpriseRequest ? (
              <div className="px-4 py-8 text-center">
                <p className="text-control font-medium text-foreground">No notifications yet</p>
                <p className="mt-1 text-small text-muted-foreground">We'll let you know when something important happens.</p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {notificationItems.map((item) => (
                  <Invitation key={item.id} item={item} busy={actingInviteId === item.inviteId} onAction={handleNotificationAction} />
                ))}
              </div>
            )}
          </div>
          <div className="border-t border-border p-2.5">
            <Button variant="outline" size="sm" className="w-full" onClick={() => { navigate('/notifications'); close(); }}>
              View all notifications
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationsMenu;
