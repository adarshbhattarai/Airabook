import React from 'react';
import { Switch } from '@/components/ui/switch';

// Approves a READY file for the public website chatbot. Indexing ("Read") alone keeps a file team-only.
// `hideLabel` is for a table with its own Chatbot column.
export default function FileChatbotSwitch({ name, available, enabled, busy, onChange, hideLabel = false }) {
  const title = !available ? 'Chatbot access is unavailable until this file is ready.'
    : !onChange ? 'Only workspace owners and admins can change chatbot access.'
      : enabled ? 'Website chatbot visitors can get answers from this file. Publish the chatbot again to apply changes.'
        : 'Allow website chatbot visitors to get answers from this file.';

  return <label className="flex items-center gap-1.5 text-small text-muted-foreground" title={title}>
    <Switch aria-label={`Use ${name} in chatbot`} checked={enabled} disabled={!available || !onChange || busy}
      onCheckedChange={(checked) => onChange?.(checked)} size="sm" />
    {!hideLabel && <span>Chatbot</span>}
  </label>;
}
