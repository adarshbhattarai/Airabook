import React from 'react';
import { Download } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatDuration } from '@/lib/movies';

const DownloadRow = ({ title, hint, href, primary, testId }) => (
  <div className="flex items-center justify-between gap-3 border-t border-border py-3">
    <div>
      <p className="text-control font-medium text-foreground">{title}</p>
      <p className="text-small text-muted-foreground">{hint}</p>
    </div>
    <Button asChild size="sm" variant={primary ? 'appPrimary' : 'outline'}>
      <a href={href} download target="_blank" rel="noreferrer" data-testid={testId}>
        <Download aria-hidden="true" className="mr-2 h-4 w-4" />Download
      </a>
    </Button>
  </div>
);

/** The finished video with its files. */
export default function MoviePlayer({ movie, outdated }) {
  const { output } = movie;
  const portrait = movie.aspects?.[0] === '9:16';
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_344px]">
      <section aria-label="Finished video" className="rounded-card border border-border bg-card p-4">
        <video key={output.videoUrl} src={output.videoUrl} poster={output.posterUrl || undefined} controls playsInline
          preload="metadata" data-testid="movie-player"
          className={`w-full rounded-card bg-black object-contain ${portrait ? 'max-h-[70vh]' : 'aspect-video'}`} />
        <p className="mt-3 text-control text-muted-foreground">
          {formatDuration(output.durationMs)} · {portrait ? 'Portrait 9:16' : 'Landscape 16:9'}
          {outdated && ' · made before your latest changes'}
        </p>
      </section>
      <section aria-labelledby="movie-download-title" className="rounded-card border border-border bg-card p-4">
        <h2 id="movie-download-title" className="text-section text-foreground">Download</h2>
        <p className="mb-3 mt-1 text-small text-muted-foreground">
          Anyone with a link can open the file. {movie.versions ? 'The links work until you delete this version or the book.' : 'The links stop working when you join the video again or delete the book.'}
        </p>
        <DownloadRow primary title="Video" hint="MP4" href={output.videoUrl} testId="movie-download-video" />
        {output.captionsUrl && <DownloadRow title="Captions" hint="VTT, same words as the narration" href={output.captionsUrl} testId="movie-download-captions" />}
        {output.posterUrl && <DownloadRow title="Poster image" hint="JPG, for sharing" href={output.posterUrl} testId="movie-download-poster" />}
      </section>
    </div>
  );
}
