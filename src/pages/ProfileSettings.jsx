import React from 'react';
import PageTitle, { PageContent } from '@/components/app/PageTitle';
import AvatarSection from '@/components/settings/AvatarSection';
import BillingSection from '@/components/settings/BillingSection';
import ProfileFields from '@/components/settings/ProfileFields';
import { Button } from '@/components/ui/button';
import useProfileSettings from '@/hooks/useProfileSettings';

const ProfileSettings = () => {
  const { profile, avatar, billing, hasUnsavedChanges, isSavingProfile, cancel, save } = useProfileSettings();
  const cannotSave = !hasUnsavedChanges || isSavingProfile || avatar.isUploading;

  return (
    <PageContent className="max-w-[784px]">
      <PageTitle title="Profile Settings" description="Update how you appear across Airäbook and keep your account secure." />
      {/* The bar sticks only while the form is on screen, so it never covers the billing section below it. */}
      <form onSubmit={save}>
        <ProfileFields profile={profile} />
        <AvatarSection avatar={avatar} />
        <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-background py-3.5">
          <span className="flex items-center gap-2 text-control text-muted-foreground">
            {hasUnsavedChanges && <span aria-hidden="true" className="h-[7px] w-[7px] rounded-full bg-warning" />}
            {hasUnsavedChanges ? 'Unsaved changes' : 'All changes saved'}
          </span>
          <div className="flex gap-2">
            <Button type="button" variant="outline" onClick={cancel} disabled={cannotSave}>Cancel</Button>
            <Button type="submit" disabled={cannotSave}>
              {isSavingProfile ? 'Saving Changes...' : avatar.isUploading ? 'Uploading...' : 'Save changes'}
            </Button>
          </div>
        </div>
      </form>
      <div className="mt-7"><BillingSection billing={billing} /></div>
    </PageContent>
  );
};

export default ProfileSettings;
