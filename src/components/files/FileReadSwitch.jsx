import React from 'react';
import { Switch } from '@/components/ui/switch';

export default function FileReadSwitch({ name, supported, enabled, busy, onRead }) {
  const title = !supported ? 'AI reading is unavailable for this format.'
    : enabled ? 'AI reading enabled; this cannot be turned off.'
      : onRead ? 'Allow Aira to read and index this document for search.'
        : 'AI reading is unavailable for this file.';

  return <label className="flex items-center gap-1.5 text-xs font-medium text-app-gray-700" title={title}>
    <Switch aria-label={`Read ${name}`} checked={enabled} disabled={!supported || !onRead || busy || enabled}
      onCheckedChange={(checked) => { if (checked) onRead?.(); }}
      className="h-5 w-9 data-[state=checked]:bg-app-iris data-[state=unchecked]:bg-app-gray-300 [&>span]:h-4 [&>span]:w-4 [&>span]:data-[state=checked]:translate-x-4" />
    <span>Read</span>
  </label>;
}
