import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/context/AuthContext';
import { firestore } from '@/lib/firebase';
import { collabApi, getCallableErrorMessage } from '@/services/collabApi';

const COAUTHOR_SLOT_LIMIT = 5;

export const useCoAuthors = ({
  bookId,
  book,
  setBook,
  isOwner,
  collaborationPermissions,
  canOpenCoAuthorModal,
  refreshBookData,
}) => {
  const { user, resendVerificationEmail } = useAuth();
  const [coAuthorModalOpen, setCoAuthorModalOpen] = useState(false);
  const [userSearchQuery, setUserSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [coAuthorUsers, setCoAuthorUsers] = useState([]);
  const searchTimeoutRef = useRef(null);
  const [pendingInvites, setPendingInvites] = useState([]);
  const [inviteCanManageMedia, setInviteCanManageMedia] = useState(false);
  const [inviteCanInviteCoAuthors, setInviteCanInviteCoAuthors] = useState(false);
  const [permissionSavingUid, setPermissionSavingUid] = useState('');
  const [isSendingVerificationEmail, setIsSendingVerificationEmail] = useState(false);
  const [verificationEmailSent, setVerificationEmailSent] = useState(false);
  const wasCoAuthorModalOpenRef = useRef(false);
  const { toast } = useToast();

  // User search function
  const searchUsers = useCallback(async (searchTerm) => {
    if (!searchTerm || searchTerm.length < 2) {
      setSearchResults([]);
      return;
    }

    setIsSearching(true);
    try {
      const result = await collabApi.searchUsers(searchTerm);
      setSearchResults(result.results || []);
    } catch (error) {
      console.error('Error searching users:', error);
      toast({
        title: 'Search Error',
        description: getCallableErrorMessage(error, 'Failed to search users. Please try again.'),
        variant: 'destructive',
      });
    } finally {
      setIsSearching(false);
    }
  }, [setSearchResults, setIsSearching, toast]);

  // Debounced user search
  useEffect(() => {
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    if (userSearchQuery && coAuthorModalOpen) {
      searchTimeoutRef.current = setTimeout(() => {
        searchUsers(userSearchQuery);
      }, 500);
    } else {
      setSearchResults([]);
    }

    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
    };
  }, [userSearchQuery, coAuthorModalOpen, searchUsers]);

  const loadPendingInvites = useCallback(async () => {
    if (!bookId || !canOpenCoAuthorModal || !collaborationPermissions.canManagePendingInvites || !user?.emailVerified) {
      setPendingInvites([]);
      return;
    }

    try {
      const result = await collabApi.listPendingCoAuthorInvites({ bookId, pageSize: 50 });
      setPendingInvites(Array.isArray(result?.invites) ? result.invites : []);
    } catch (error) {
      // Do not interrupt invite flow with non-critical pending invite list errors.
      console.warn('Pending invites list could not be loaded:', error);
      setPendingInvites([]);
    }
  }, [
    bookId,
    canOpenCoAuthorModal,
    collaborationPermissions.canManagePendingInvites,
    user?.emailVerified,
  ]);

  const handleSendVerificationEmail = async () => {
    setIsSendingVerificationEmail(true);
    try {
      await resendVerificationEmail();
      setVerificationEmailSent(true);
      toast({
        title: 'Verification email sent',
        description: 'Please check your inbox and spam folder.',
      });
    } catch (error) {
      toast({
        title: 'Could not send verification email',
        description: error?.message || 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsSendingVerificationEmail(false);
    }
  };

  // Handle invite co-author
  const handleInviteCoAuthor = async (userToInvite) => {
    if (!canOpenCoAuthorModal || !collaborationPermissions.canInviteCoAuthors) return;
    if (coAuthorSlotsFull) {
      toast({
        title: 'Co-author limit reached',
        description: `This book allows up to ${COAUTHOR_SLOT_LIMIT} total co-author slots (active + pending invites).`,
        variant: 'destructive',
      });
      return;
    }

    try {
      const result = await collabApi.inviteCoAuthor({
        bookId,
        uid: userToInvite.id,
        canManageMedia: inviteCanManageMedia,
        canInviteCoAuthors: isOwner && inviteCanInviteCoAuthors,
      });

      toast({
        title: 'Invitation Sent',
        description: result?.status === 'resent'
          ? `${userToInvite.displayName} invitation was resent.`
          : `${userToInvite.displayName} has been invited as a co-author.`,
      });

      // Clear search
      setUserSearchQuery('');
      setSearchResults([]);
      await loadPendingInvites();
    } catch (error) {
      console.error('Error inviting co-author:', error);
      toast({
        title: 'Invitation Failed',
        description: getCallableErrorMessage(error, 'Failed to send invitation. Please try again.'),
        variant: 'destructive',
      });
    }
  };

  // Handle remove co-author
  const handleRemoveCoAuthor = async (userId) => {
    if (!canOpenCoAuthorModal || !collaborationPermissions.canRemoveCoAuthors) return;

    try {
      await collabApi.removeCoAuthor({ bookId, coAuthorUid: userId });
      await refreshBookData();
      await loadPendingInvites();
      toast({
        title: 'Co-Author Removed',
        description: 'The co-author has been removed from this book.',
      });
    } catch (error) {
      console.error('Error removing co-author:', error);
      toast({
        title: 'Error',
        description: getCallableErrorMessage(error, 'Failed to remove co-author. Please try again.'),
        variant: 'destructive',
      });
    }
  };

  const handleCoAuthorPermissionToggle = async (targetUid, field, nextValue) => {
    if (!isOwner || !targetUid || !field) return;
    const current = {
      canManageMedia: !!book?.memberPermissions?.[targetUid]?.canManageMedia,
      canInviteCoAuthors: !!book?.memberPermissions?.[targetUid]?.canInviteCoAuthors,
      canManagePendingInvites: !!book?.memberPermissions?.[targetUid]?.canManagePendingInvites,
      canRemoveCoAuthors: !!book?.memberPermissions?.[targetUid]?.canRemoveCoAuthors,
    };
    const nextPermissions = { ...current, [field]: !!nextValue };

    setPermissionSavingUid(targetUid);
    try {
      const result = await collabApi.setCoAuthorPermissions({
        bookId,
        targetUid,
        permissions: nextPermissions,
      });
      const appliedPermissions = result?.permissions || nextPermissions;
      setBook((prev) => ({
        ...prev,
        memberPermissions: {
          ...(prev?.memberPermissions || {}),
          [targetUid]: appliedPermissions,
        },
      }));
      toast({ title: 'Permissions updated' });
    } catch (error) {
      toast({
        title: 'Permissions update failed',
        description: getCallableErrorMessage(error, 'Could not update co-author permissions.'),
        variant: 'destructive',
      });
    } finally {
      setPermissionSavingUid('');
    }
  };

  // Get co-authors list (excluding owner)
  const coAuthors = useMemo(() => (
    book?.members
      ? Object.entries(book.members)
        .filter(([uid, role]) => uid !== book.ownerId && role === 'Co-author')
        .map(([uid]) => uid)
      : []
  ), [book?.members, book?.ownerId]);
  const pendingInviteCountForLimit = collaborationPermissions.canManagePendingInvites ? pendingInvites.length : 0;
  const coAuthorSlotsUsed = coAuthors.length + pendingInviteCountForLimit;
  const coAuthorSlotsFull = coAuthorSlotsUsed >= COAUTHOR_SLOT_LIMIT;
  const canInviteCoAuthors = collaborationPermissions.canInviteCoAuthors && !!user?.emailVerified;
  const disableCoAuthorActions = !canInviteCoAuthors || coAuthorSlotsFull;
  const getSearchResultAccessState = useCallback((targetUid) => {
    if (!targetUid) return 'inviteable';
    if (targetUid === book?.ownerId || book?.members?.[targetUid] === 'Owner') return 'owner';
    if (book?.members?.[targetUid] === 'Co-author') return 'coauthor';
    if (targetUid === user?.uid) return 'self';
    return 'inviteable';
  }, [book?.members, book?.ownerId, user?.uid]);

  // Fetch co-author user details while modal is open.
  useEffect(() => {
    const fetchCoAuthorDetails = async () => {
      if (coAuthors.length === 0) {
        setCoAuthorUsers([]);
        return;
      }

      try {
        const userPromises = coAuthors.map(async (uid) => {
          const userRef = doc(firestore, 'users', uid);
          const userSnap = await getDoc(userRef);
          if (userSnap.exists()) {
            return { id: uid, ...userSnap.data() };
          }
          return { id: uid, displayName: 'Unknown User', email: '' };
        });
        const users = await Promise.all(userPromises);
        setCoAuthorUsers(users);
      } catch (error) {
        console.error('Error fetching co-author details:', error);
      }
    };

    if (!coAuthorModalOpen) return;
    fetchCoAuthorDetails();
  }, [coAuthors, coAuthorModalOpen]);

  // Initialize co-author modal state once per open to avoid resetting form controls.
  useEffect(() => {
    if (!coAuthorModalOpen) {
      wasCoAuthorModalOpenRef.current = false;
      setVerificationEmailSent(false);
      setIsSendingVerificationEmail(false);
      return;
    }

    if (wasCoAuthorModalOpenRef.current) return;
    wasCoAuthorModalOpenRef.current = true;

    setInviteCanManageMedia(false);
    setInviteCanInviteCoAuthors(false);
    refreshBookData();

    if (user?.emailVerified && collaborationPermissions.canManagePendingInvites) {
      loadPendingInvites();
    }
  }, [
    coAuthorModalOpen,
    loadPendingInvites,
    refreshBookData,
    collaborationPermissions.canManagePendingInvites,
    user?.emailVerified,
  ]);

  return {
    open: coAuthorModalOpen,
    onOpenChange: setCoAuthorModalOpen,
    slotLimit: COAUTHOR_SLOT_LIMIT,
    slotsFull: coAuthorSlotsFull,
    actionsDisabled: disableCoAuthorActions,
    canInviteCoAuthors,
    userSearchQuery,
    setUserSearchQuery,
    searchResults,
    isSearching,
    getSearchResultAccessState,
    inviteCanManageMedia,
    setInviteCanManageMedia,
    inviteCanInviteCoAuthors,
    setInviteCanInviteCoAuthors,
    isSendingVerificationEmail,
    verificationEmailSent,
    handleSendVerificationEmail,
    handleInviteCoAuthor,
    coAuthorUsers,
    permissionSavingUid,
    handleRemoveCoAuthor,
    handleCoAuthorPermissionToggle,
  };
};
