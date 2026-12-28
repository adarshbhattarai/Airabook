import React from 'react';
import SettingsSection, { SettingsField } from '@/components/settings/SettingsSection';
import { Input } from '@/components/ui/input';
import { defaultAvatars } from '@/constants/avatars';
import { choiceClass } from '@/lib/movieClips';

const AvatarSection = ({ avatar }) => (
  <SettingsSection title="Avatar" description="Choose a preset or upload a photo.">
    <div className="flex flex-col gap-6 sm:flex-row">
      <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-muted">
        {avatar.selected
          ? <img src={avatar.selected} alt="Selected avatar" className="h-full w-full object-cover" />
          : <span className="text-small text-muted-foreground">No photo</span>}
      </div>
      <div className="min-w-0 flex-1 space-y-5">
        <div role="group" aria-label="Presets" className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {defaultAvatars.map(({ url, label }) => (
            <button
              type="button"
              key={url}
              aria-pressed={avatar.preset === url}
              onClick={() => avatar.choosePreset(url)}
              className={`flex items-center gap-2.5 ${choiceClass(avatar.preset === url)}`}
            >
              <img src={url} alt="" className="h-8 w-8 rounded-control object-cover" />
              <span className="text-control text-foreground">{label}</span>
            </button>
          ))}
        </div>
        <SettingsField id="avatar-file" label="Upload a photo" hint={avatar.isUploading ? 'Uploading...' : ''}>
          <Input id="avatar-file" type="file" accept="image/*" onChange={avatar.upload} />
        </SettingsField>
      </div>
    </div>
  </SettingsSection>
);

export default AvatarSection;
