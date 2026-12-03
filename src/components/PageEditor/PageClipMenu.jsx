import { useRef, useState } from 'react';
import { ChevronRight, Clapperboard, Play, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const emptyClipLabels = {
  pending: 'Checking clip status…',
  error: 'Clip status unavailable',
  success: 'Not created',
};

const jobStatusLabels = {
  QUEUED: 'Video queued',
  GENERATING: 'Generating video…',
  FAILED: 'Video generation failed',
};

export default function PageClipMenu({ pageNumber, previewUrl, status = 'pending', jobStatus, canGenerate, generateDisabled, onGenerate }) {
  const triggerRef = useRef(null);
  const [playingUrl, setPlayingUrl] = useState(null);
  const [playbackError, setPlaybackError] = useState(false);
  const statusLabel = jobStatusLabels[jobStatus] ?? (previewUrl ? 'Clips generated' : emptyClipLabels[status]);
  const generating = jobStatus === 'QUEUED' || jobStatus === 'GENERATING';

  return (
    <>
      <span className="relative inline-flex shrink-0">
        <DropdownMenu modal={false}>
          <DropdownMenuTrigger asChild>
            <Button
              ref={triggerRef}
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Page ${pageNumber} clip: ${statusLabel}`}
              className={`peer group h-7 w-7 rounded-lg p-0 ${previewUrl
                ? 'bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 hover:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300'
                : 'text-muted-foreground hover:bg-accent hover:text-foreground'}`}
            >
              <ChevronRight aria-hidden="true" className="h-4 w-4 transition-transform group-data-[state=open]:rotate-90" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-44 rounded-xl p-1.5">
            <DropdownMenuLabel className="text-xs text-muted-foreground">Page {pageNumber} clip</DropdownMenuLabel>
            {generating && <DropdownMenuItem disabled>{statusLabel}</DropdownMenuItem>}
            {previewUrl ? (
              <DropdownMenuItem className="gap-2 rounded-lg" onSelect={() => {
                setPlaybackError(false);
                setPlayingUrl(previewUrl);
              }}>
                <Play aria-hidden="true" className="h-4 w-4" />Watch clip
              </DropdownMenuItem>
            ) : canGenerate && !generating ? (
              <DropdownMenuItem className="gap-2 rounded-lg" disabled={generateDisabled} onSelect={onGenerate}>
                <Clapperboard aria-hidden="true" className="h-4 w-4" />Generate clip
              </DropdownMenuItem>
            ) : !generating && (
              <DropdownMenuItem disabled>{statusLabel}</DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        <span aria-hidden="true" className="pointer-events-none absolute left-1/2 top-full z-30 mt-1.5 hidden -translate-x-1/2 whitespace-nowrap rounded-md border bg-popover px-2 py-1 text-xs text-popover-foreground shadow-md peer-hover:block peer-focus-visible:block peer-data-[state=open]:!hidden">
          {statusLabel}
        </span>
      </span>
      <Dialog open={!!playingUrl} onOpenChange={(open) => { if (!open) setPlayingUrl(null); }}>
        <DialogContent
          aria-describedby={undefined}
          className="max-w-2xl rounded-2xl border bg-background p-4 text-foreground shadow-2xl sm:p-5"
          onCloseAutoFocus={(event) => { event.preventDefault(); triggerRef.current?.focus(); }}
        >
          <DialogHeader className="mb-3 flex-row items-center justify-between space-y-0 text-left">
            <DialogTitle>Page {pageNumber} clip</DialogTitle>
            <Button type="button" variant="ghost" size="icon" className="h-8 w-8 rounded-lg" aria-label="Close clip player" onClick={() => setPlayingUrl(null)}>
              <X aria-hidden="true" className="h-4 w-4" />
            </Button>
          </DialogHeader>
          <video aria-label={`Page ${pageNumber} clip video`} src={playingUrl || undefined} controls playsInline autoPlay className="aspect-video max-h-[65vh] w-full rounded-xl bg-black" onError={() => setPlaybackError(true)} />
          {playbackError && <p role="status" className="mt-3 text-sm text-muted-foreground">This clip could not be played.</p>}
        </DialogContent>
      </Dialog>
    </>
  );
}
