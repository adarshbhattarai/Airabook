import React from 'react';
import { Switch } from '@/components/ui/switch';

export default function FileReadSwitch({ name, supported, enabled, busy, onRead }) {
  const title = !supported ? 'AI reading is unavailable for this format.'
    : enabled ? 'AI reading enabled; this cannot be turned off.'
      : onRead ? 'Allow Aira to read and index this document for search.'
        : 'AI reading is unavailable for this file.';

  return <label className="flex items-center gap-1.5 text-small text-muted-foreground" title={title}>
    <Switch aria-label={`Read ${name}`} checked={enabled} disabled={!supported || !onRead || busy || enabled}
      onCheckedChange={(checked) => { if (checked) onRead?.(); }} size="sm" />
    <span>Read</span>
  </label>;
}
