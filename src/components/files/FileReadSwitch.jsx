import React from 'react';
import { Switch } from '@/components/ui/switch';

/** Lets Aira read a file. `hideLabel` is for a table with its own Read column. */
export default function FileReadSwitch({ name, supported, enabled, busy, onRead, hideLabel = false }) {
  const title = !supported ? 'AI reading is unavailable for this format.'
    : enabled ? 'AI reading enabled; this cannot be turned off.'
      : onRead ? 'Allow Aira to read and index this document for search.'
        : 'AI reading is unavailable for this file.';

  return <label className="flex items-center gap-1.5 text-small text-muted-foreground" title={title}>
    <Switch aria-label={`Read ${name}`} checked={enabled} disabled={!supported || !onRead || busy || enabled}
      onCheckedChange={(checked) => { if (checked) onRead?.(); }} size="sm"
      // On is permanent, so it is disabled, but it should still look on.
      className={enabled ? 'disabled:opacity-100' : undefined} />
    {!hideLabel && <span>Read</span>}
  </label>;
}
