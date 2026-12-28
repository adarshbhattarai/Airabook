import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/use-toast';
import useEnterpriseOnboardingNotification from '@/hooks/useEnterpriseOnboardingNotification';
import { collabApi, getCallableErrorMessage } from '@/services/collabApi';

// Unread count plus the newest invitations, loaded each time the panel opens.
const useNotificationPreview = ({ open, pageSize }) => {
  const { appUser } = useAuth();
  const { toast } = useToast();
  const [notificationItems, setNotificationItems] = useState([]);
  const [notificationLoading, setNotificationLoading] = useState(false);
  const [actingInviteId, setActingInviteId] = useState(null);

  const pendingInvitesCount = Math.max(0, Number(appUser?.notificationCounters?.pendingInvites || 0));
  const { request: enterpriseRequest, dismiss: dismissEnterpriseRequest } = useEnterpriseOnboardingNotification();
  const notificationCount = pendingInvitesCount + (enterpriseRequest ? 1 : 0);
  const badgeLabel = notificationCount > 99 ? '99+' : String(notificationCount);

  const loadNotifications = useCallback(async () => {
    setNotificationLoading(true);
    try {
      const result = await collabApi.listNotifications({ pageSize });
      setNotificationItems(Array.isArray(result?.notifications) ? result.notifications : []);
    } catch (error) {
      toast({
        title: 'Notifications',
        description: getCallableErrorMessage(error, 'Failed to load notifications.'),
        variant: 'destructive',
      });
    } finally {
      setNotificationLoading(false);
    }
  }, [pageSize, toast]);

  useEffect(() => {
    if (!open) return;
    loadNotifications();
  }, [open, loadNotifications]);

  const handleNotificationAction = async (inviteId, action) => {
    setActingInviteId(inviteId);
    try {
      await collabApi.respondCoAuthorInvite({ inviteId, action });
      setNotificationItems((prev) => prev.filter((item) => item.inviteId !== inviteId));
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

  return {
    pendingInvitesCount, enterpriseRequest, dismissEnterpriseRequest, notificationCount, badgeLabel,
    notificationItems, notificationLoading, actingInviteId, handleNotificationAction,
  };
};

export default useNotificationPreview;
