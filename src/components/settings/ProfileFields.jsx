import React from 'react';
import SettingsSection, { SettingsField } from '@/components/settings/SettingsSection';
import { Input } from '@/components/ui/input';
import { NativeSelect } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { PROFILE_LIMITS } from '@/constants/profileLimits';

const SPEAKING_LANGUAGE_OPTIONS = [
  { value: 'English', label: 'English' },
  { value: 'Nepali', label: 'Nepali (नेपाली)' },
  { value: 'Korean', label: 'Korean (한국어)' },
];
// 16px on phones, so iOS does not zoom into the field.
const fieldClass = 'max-sm:text-base';

const LanguageSelect = ({ id, value, onChange }) => (
  <NativeSelect id={id} className={fieldClass} value={value} onChange={(event) => onChange(event.target.value)}>
    {SPEAKING_LANGUAGE_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
  </NativeSelect>
);

const ProfileFields = ({ profile }) => (
  <>
    <SettingsSection title="Account">
      <div className="space-y-5">
        <div className="grid gap-5 sm:grid-cols-2">
          <SettingsField id="display-name" label="Display name" count={`${profile.displayName.length}/${PROFILE_LIMITS.displayName}`}>
            <Input id="display-name" className={fieldClass} value={profile.displayName} onChange={(event) => profile.setDisplayName(event.target.value)}
              placeholder="Your name" maxLength={PROFILE_LIMITS.displayName} required />
          </SettingsField>
          <SettingsField id="email" label="Email">
            <Input id="email" type="email" className={fieldClass} value={profile.email} disabled />
          </SettingsField>
        </div>
        <SettingsField id="writing-context" label="Writing Context" count={`${profile.writingContext.length}/${PROFILE_LIMITS.writingContext}`}>
          <Textarea
            id="writing-context"
            className={`min-h-[110px] ${fieldClass}`}
            value={profile.writingContext}
            onChange={(event) => {
              const { value } = event.target;
              if (value.length <= PROFILE_LIMITS.writingContext) profile.setWritingContext(value);
            }}
            placeholder="Describe your writing style, preferred genres, or any context for the AI..."
            maxLength={PROFILE_LIMITS.writingContext}
          />
        </SettingsField>
      </div>
    </SettingsSection>

    <SettingsSection
      title="Conversation languages"
      description="Choose the language Airabook should speak back to you in, and the language you usually speak during talk mode."
    >
      <div className="grid gap-5 sm:grid-cols-2">
        <SettingsField id="user-language" label="You speak in" hint="This helps Airabook expect the right language when you speak.">
          <LanguageSelect id="user-language" value={profile.userSpeakingLanguage} onChange={profile.setUserSpeakingLanguage} />
        </SettingsField>
        <SettingsField id="agent-language" label="Airabook replies in" hint="This sets the assistant's spoken response language.">
          <LanguageSelect id="agent-language" value={profile.agentSpeakingLanguage} onChange={profile.setAgentSpeakingLanguage} />
        </SettingsField>
      </div>
    </SettingsSection>
  </>
);

export default ProfileFields;
