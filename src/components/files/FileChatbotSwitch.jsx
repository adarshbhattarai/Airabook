import React from 'react';
import { Switch } from '@/components/ui/switch';

// Approves a READY file for the public website chatbot. Indexing ("Read") alone keeps a file team-only.
export default function FileChatbotSwitch({ name, available, enabled, busy, onChange }) {
  const title = !available ? 'Chatbot access is unavailable until this file is ready.'
    : !onChange ? 'Only workspace owners and admins can change chatbot access.'
      : enabled ? 'Website chatbot visitors can get answers from this file. Publish the chatbot again to apply changes.'
        : 'Allow website chatbot visitors to get answers from this file.';

  return <label className="flex items-center gap-1.5 text-xs font-medium text-app-gray-700" title={title}>
    <Switch aria-label={`Use ${name} in chatbot`} checked={enabled} disabled={!available || !onChange || busy}
      onCheckedChange={(checked) => onChange?.(checked)}
      className="h-5 w-9 data-[state=checked]:bg-app-iris data-[state=unchecked]:bg-app-gray-300 [&>span]:h-4 [&>span]:w-4 [&>span]:data-[state=checked]:translate-x-4" />
    <span>Chatbot</span>
  </label>;
}
