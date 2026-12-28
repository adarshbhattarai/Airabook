import React from 'react';
import { Button } from '@/components/ui/button';

/** Asks before a video is cancelled, or before joining its parts is stopped. */
export default function MovieCancelPrompt({ joining, disabled, onKeep, onConfirm }) {
  return (
    <div role="alertdialog" aria-label="Cancel this video?" className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-card p-4">
      <p className="text-control text-foreground">
        {joining
          ? 'Stop joining? Your clips are kept. Narration already recorded is charged.'
          : 'Cancel this video? Clips already being made finish and are charged. They stay on their pages.'}
      </p>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={onKeep}>Keep going</Button>
        <Button variant="destructive" size="sm" disabled={disabled} data-testid="movie-cancel-confirm" onClick={onConfirm}>
          {joining ? 'Stop joining' : 'Cancel video'}
        </Button>
      </div>
    </div>
  );
}
