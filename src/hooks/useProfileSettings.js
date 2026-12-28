import { useEffect, useMemo, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/components/ui/use-toast';
import { functions, storage } from '@/lib/firebase';
import { PROFILE_LIMITS } from '@/constants/profileLimits';
import { getBillingPlanLabel, getCreditBalance, getIncludedCreditsMonthly, hasVoiceAssistantAccess, isBillingRecoverable, normalizePlanState } from '@/lib/billing';
import { ensureStorageUploadAuth, getStorageUploadDebugContext, logStorageUploadFailure } from '@/lib/storageUpload';

/** The settings form: the profile being edited, saving it, and the billing summary with its actions. */
const useProfileSettings = () => {
  const { user, appUser, billing, updateUserProfile } = useAuth();
  const { toast } = useToast();

  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [currentAvatar, setCurrentAvatar] = useState('');
  const [customAvatar, setCustomAvatar] = useState('');
  const [writingContext, setWritingContext] = useState('');
  const [agentSpeakingLanguage, setAgentSpeakingLanguage] = useState('English');
  const [userSpeakingLanguage, setUserSpeakingLanguage] = useState('English');

  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [billingAction, setBillingAction] = useState('');
  const [initialProfile, setInitialProfile] = useState(null);

  useEffect(() => {
    const storedProfile = appUser?.profile || {};
    const activeDisplayName = (appUser?.displayName || user?.displayName || '').slice(0, PROFILE_LIMITS.displayName);
    const activeEmail = appUser?.email || user?.email || '';
    const activeAvatar = appUser?.photoURL || user?.photoURL || '';
    const activeWritingContext = (storedProfile.writingContext || appUser?.writingContext || '').slice(0, PROFILE_LIMITS.writingContext);
    const legacyLanguage = appUser?.language || 'English';
    const activeAgentSpeakingLanguage =
      storedProfile.agentSpeakingLanguage || appUser?.agentSpeakingLanguage || appUser?.userSpeakingLanguage || legacyLanguage;
    const activeUserSpeakingLanguage =
      storedProfile.userSpeakingLanguage || appUser?.userSpeakingLanguage || appUser?.agentSpeakingLanguage || legacyLanguage;

    setDisplayName(activeDisplayName);
    setEmail(activeEmail);
    setCurrentAvatar(activeAvatar);
    setWritingContext(activeWritingContext);
    setAgentSpeakingLanguage(activeAgentSpeakingLanguage);
    setUserSpeakingLanguage(activeUserSpeakingLanguage);
    setCustomAvatar('');
    setInitialProfile({
      displayName: activeDisplayName,
      writingContext: activeWritingContext,
      agentSpeakingLanguage: activeAgentSpeakingLanguage,
      userSpeakingLanguage: activeUserSpeakingLanguage,
      avatar: activeAvatar || '',
    });
  }, [appUser, user]);

  const selectedAvatar = useMemo(() => customAvatar || currentAvatar, [customAvatar, currentAvatar]);

  const hasUnsavedChanges = useMemo(() => {
    if (!initialProfile) return false;
    return (
      displayName !== initialProfile.displayName ||
      writingContext !== initialProfile.writingContext ||
      agentSpeakingLanguage !== initialProfile.agentSpeakingLanguage ||
      userSpeakingLanguage !== initialProfile.userSpeakingLanguage ||
      (selectedAvatar || '') !== (initialProfile.avatar || '')
    );
  }, [displayName, writingContext, agentSpeakingLanguage, userSpeakingLanguage, selectedAvatar, initialProfile]);

  const [isUploading, setIsUploading] = useState(false);
  const planState = normalizePlanState(billing);
  const hasVoiceAccess = hasVoiceAssistantAccess(billing);
  const billingPlanLabel = getBillingPlanLabel(billing);
  const creditBalance = getCreditBalance(billing);
  const includedCreditsMonthly = getIncludedCreditsMonthly(billing);
  const billingEndDate = billing?.currentPeriodEnd?.toDate
    ? billing.currentPeriodEnd.toDate()
    : (billing?.currentPeriodEnd ? new Date(billing.currentPeriodEnd) : null);
  const formattedBillingEndDate = billingEndDate && !Number.isNaN(billingEndDate.getTime())
    ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(billingEndDate)
    : '';

  const handleAvatarFile = async (event) => {
    const file = event.target.files?.[0];
    if (!file || !user) return;
    const timestamp = Date.now();
    const storagePath = `${user.uid}/avatars/${timestamp}_${file.name}`;

    try {
      setIsUploading(true);
      // Create a reference to 'userId/avatars/timestamp_filename'
      const storageRef = ref(storage, storagePath);
      await ensureStorageUploadAuth({
        storagePath,
        uploadSource: 'profile_avatar',
      });

      // Upload the file
      const snapshot = await uploadBytes(storageRef, file);

      // Get the download URL
      const downloadURL = await getDownloadURL(snapshot.ref);

      // Update state with the new URL
      setCustomAvatar(downloadURL);
      setCurrentAvatar(''); // Clear preset selection if any

      toast({
        title: 'Avatar uploaded',
        description: 'Your new avatar is ready to be saved.',
      });
    } catch (error) {
      logStorageUploadFailure({
        error,
        storagePath,
        file,
        uploadSource: 'profile_avatar',
        userUid: user?.uid || '',
        extra: await getStorageUploadDebugContext(),
      });
      console.error("Error uploading avatar:", error);
      toast({
        title: 'Upload failed',
        description: 'Failed to upload avatar image. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleCancel = () => {
    if (!initialProfile) return;
    setDisplayName(initialProfile.displayName);
    setWritingContext(initialProfile.writingContext);
    setAgentSpeakingLanguage(initialProfile.agentSpeakingLanguage);
    setUserSpeakingLanguage(initialProfile.userSpeakingLanguage);
    setCurrentAvatar(initialProfile.avatar || '');
    setCustomAvatar('');
  };

  const handleProfileSave = async (event) => {
    event.preventDefault();
    const normalizedDisplayName = displayName.trim();

    if (normalizedDisplayName.length === 0 || normalizedDisplayName.length > PROFILE_LIMITS.displayName) {
      toast({
        title: 'Invalid display name',
        description: `Display name must be between 1 and ${PROFILE_LIMITS.displayName} characters.`,
        variant: 'destructive',
      });
      return;
    }

    if (writingContext.length > PROFILE_LIMITS.writingContext) {
      toast({
        title: 'Writing context is too long',
        description: `Writing context cannot exceed ${PROFILE_LIMITS.writingContext} characters.`,
        variant: 'destructive',
      });
      return;
    }

    setIsSavingProfile(true);

    try {
      await updateUserProfile({
        displayName: normalizedDisplayName,
        email,
        photoURL: selectedAvatar,
        writingContext,
        agentSpeakingLanguage,
        userSpeakingLanguage,
        language: agentSpeakingLanguage,
      });

      toast({
        title: 'Profile updated',
        description: 'Your profile details were saved successfully.',
      });
      setDisplayName(normalizedDisplayName);
      setCurrentAvatar(selectedAvatar || '');
      setCustomAvatar('');
      setInitialProfile({
        displayName: normalizedDisplayName,
        writingContext,
        agentSpeakingLanguage,
        userSpeakingLanguage,
        avatar: selectedAvatar || '',
      });
    } catch (error) {
      toast({
        title: 'Unable to update profile',
        description: error.message,
        variant: 'destructive',
      });
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleManageSubscription = async () => {
    setBillingAction('portal');
    try {
      const callable = httpsCallable(functions, 'createBillingPortalSession');
      const response = await callable({
        returnUrl: `${window.location.origin}/settings`,
      });
      const url = response?.data?.url;
      if (!url) {
        throw new Error('Billing portal URL was not returned.');
      }
      window.location.href = url;
    } catch (error) {
      toast({
        title: 'Unable to open billing portal',
        description: error.message || 'Please try again.',
        variant: 'destructive',
      });
      setBillingAction('');
    }
  };

  const handleRefreshBilling = async () => {
    setBillingAction('refresh');
    try {
      const callable = httpsCallable(functions, 'refreshBillingState');
      await callable();
      toast({
        title: 'Billing refreshed',
        description: 'Your latest billing state has been synced.',
      });
    } catch (error) {
      toast({
        title: 'Unable to refresh billing',
        description: error.message || 'Please try again.',
        variant: 'destructive',
      });
    } finally {
      setBillingAction('');
    }
  };

  const choosePresetAvatar = (url) => {
    setCurrentAvatar(url);
    setCustomAvatar('');
  };

  return {
    profile: {
      displayName, setDisplayName, email, writingContext, setWritingContext,
      userSpeakingLanguage, setUserSpeakingLanguage, agentSpeakingLanguage, setAgentSpeakingLanguage,
    },
    avatar: {
      selected: selectedAvatar, preset: customAvatar ? '' : currentAvatar, choosePreset: choosePresetAvatar, upload: handleAvatarFile, isUploading,
    },
    billing: {
      planLabel: billingPlanLabel, planState, hasVoiceAccess, creditBalance, includedCreditsMonthly,
      endDate: formattedBillingEndDate, cancels: billing?.cancelAtPeriodEnd,
      canRefresh: isBillingRecoverable(billing) || planState === 'inactive',
      action: billingAction, manage: handleManageSubscription, refresh: handleRefreshBilling,
    },
    hasUnsavedChanges, isSavingProfile, cancel: handleCancel, save: handleProfileSave,
  };
};

export default useProfileSettings;
