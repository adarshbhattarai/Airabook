import React, { useState } from 'react';
import { Download, Play, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { formatDuration, isOutputOutdated, listedVersions } from '@/lib/movies';

const madeOn = (value) => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? '' : date.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
};

/** Every finished video that was kept. The user can watch, bring back or delete each one. */
export default function MovieVersions({ movie, own, restorable, disabled, onRestore, onDelete }) {
  const [watching, setWatching] = useState('');
  const [asking, setAsking] = useState(null);
  const versions = listedVersions(movie);
  if (!versions.length) return null;
  const outdated = isOutputOutdated(movie);
  const portrait = movie.aspects?.[0] === '9:16';

  const confirm = async () => {
    const action = asking.action === 'delete' ? onDelete : onRestore;
    if (await action(asking.exportId)) setAsking(null);
  };
  const restore = (exportId) => (outdated ? setAsking({ action: 'restore', exportId }) : onRestore(exportId));

  return (
    <section aria-labelledby="movie-versions-title" className="rounded-card border border-border bg-card p-4" data-testid="movie-versions">
      <h2 id="movie-versions-title" className="text-section text-foreground">Versions</h2>
      <p className="mt-1 text-small text-muted-foreground">Each finished video is kept until you delete it. Kept versions use your storage.</p>
      <ul className="mt-3 divide-y divide-border border-t border-border">
        {versions.map((version) => {
          const { exportId } = version;
          const current = exportId === movie.output?.exportId;
          const name = `Version ${version.number}`;
          const question = asking?.exportId === exportId && asking.action;
          return (
            <li key={exportId} className="py-3" data-testid={`movie-version-${version.number}`}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                <div className="min-w-0 flex-1 basis-48">
                  <p className="text-control font-medium text-foreground">
                    {name}{current && <span className="font-normal text-muted-foreground"> · current</span>}
                  </p>
                  <p className="text-small text-muted-foreground">{[madeOn(version.createdAt), formatDuration(version.durationMs)].filter(Boolean).join(' · ')}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="outline" size="sm" aria-expanded={watching === exportId}
                    onClick={() => setWatching(watching === exportId ? '' : exportId)} data-testid={`movie-version-watch-${version.number}`}>
                    <Play aria-hidden="true" className="mr-1.5 h-3.5 w-3.5" />{watching === exportId ? 'Hide' : 'Watch'}
                  </Button>
                  <Button asChild variant="ghost" size="icon" className="h-8 w-8">
                    <a href={version.videoUrl} download target="_blank" rel="noreferrer" aria-label={`Download ${name}`}><Download className="h-4 w-4" /></a>
                  </Button>
                  {own && restorable && (!current || outdated) && (
                    <Button variant="outline" size="sm" disabled={disabled} onClick={() => restore(exportId)}
                      data-testid={`movie-version-restore-${version.number}`}>
                      {current ? 'Drop my changes' : 'Use this version'}
                    </Button>
                  )}
                  {own && !current && (
                    <Button variant="ghost" size="icon" className="h-8 w-8" aria-label={`Delete ${name}`} disabled={disabled}
                      onClick={() => setAsking({ action: 'delete', exportId })} data-testid={`movie-version-delete-${version.number}`}>
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              </div>
              {question && (
                <div role="alertdialog" aria-label={question === 'delete' ? `Delete ${name}?` : `Go back to ${name}?`}
                  className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-control border border-border p-3">
                  <p className="min-w-0 flex-1 basis-56 text-control text-foreground">
                    {question === 'delete' ? `Delete ${name} for good? Its file and links stop working.`
                      : `Go back to ${name}? Changes you have not joined yet are lost.`}
                  </p>
                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => setAsking(null)}>Keep as it is</Button>
                    <Button variant={question === 'delete' ? 'destructive' : 'appPrimary'} size="sm" disabled={disabled}
                      onClick={confirm} data-testid="movie-version-confirm">
                      {question === 'delete' ? 'Delete' : 'Go back'}
                    </Button>
                  </div>
                </div>
              )}
              {watching === exportId && (
                <video src={version.videoUrl} poster={version.posterUrl || undefined} controls playsInline preload="metadata"
                  aria-label={name} data-testid="movie-version-player"
                  className={`mt-3 w-full rounded-card bg-black object-contain ${portrait ? 'max-h-[60vh]' : 'aspect-video'}`} />
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}
