import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2, Play } from 'lucide-react';
import PublicationCover from '@/components/publish/PublicationCover';
import { retryPart, useReplacedVersion } from '@/components/publish/publicationParts';
import { Button } from '@/components/ui/button';
import { choiceClass } from '@/lib/movieClips';
import { convertToEmulatorURL } from '@/lib/pageUtils';
import { listPublicationClips } from '@/services/publicationsService';

/** Plays a published movie's clips one after another. */
export default function MoviePlayer({ publication, reload }) {
  const [index, setIndex] = useState(0);
  const [started, setStarted] = useState(false);
  const [failed, setFailed] = useState(false);
  const clipsResult = useQuery({
    queryKey: ['publication-clips', publication.id, publication.versionId],
    queryFn: () => listPublicationClips(publication),
    staleTime: Infinity,
    retry: retryPart,
  });
  const { data: clips, isPending, isError } = clipsResult;
  const retry = useReplacedVersion(clipsResult, reload);
  const clip = clips?.[index];

  const play = (next) => {
    setFailed(false);
    setStarted(true);
    setIndex(next);
  };

  return (
    <div className="mt-8" data-testid="publication-player">
      <div className="relative aspect-video overflow-hidden rounded-card bg-black">
        {started && clip && !failed ? (
          <video
            key={`${index}-${clip.url}`}
            src={convertToEmulatorURL(clip.url)}
            aria-label={clip.title}
            controls
            autoPlay
            playsInline
            className="h-full w-full object-contain"
            onEnded={() => { if (index < clips.length - 1) play(index + 1); }}
            onError={() => setFailed(true)}
          />
        ) : (
          <>
            <PublicationCover title={publication.title} coverUrl={publication.coverUrl} size="large" className="h-full w-full" />
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/40 text-white">
              {isError || failed ? (
                <>
                  <p className="font-semibold">{failed ? 'This clip could not play.' : "The movie couldn't be loaded."}</p>
                  <Button type="button" variant="secondary" onClick={() => (failed ? play(index) : retry())}>Try again</Button>
                </>
              ) : (
                <button
                  type="button"
                  aria-label="Play movie"
                  disabled={isPending}
                  onClick={() => play(index)}
                  className="flex h-16 w-16 items-center justify-center rounded-full bg-[#fff] text-[#111113] shadow-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#fff]"
                >
                  {isPending ? <Loader2 className="h-6 w-6 animate-spin" /> : <Play className="ml-1 h-7 w-7" fill="currentColor" />}
                </button>
              )}
            </div>
          </>
        )}
      </div>
      {clips?.length > 1 && (
        <ol className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {clips.map((item, position) => (
            <li key={item.index}>
              <button
                type="button"
                aria-current={position === index ? 'true' : undefined}
                onClick={() => play(position)}
                className={`flex w-full items-center gap-3 text-control ${choiceClass(position === index)}`}
              >
                <span className="w-5 shrink-0 text-right tabular-nums text-muted-foreground">{position + 1}</span>
                <span className="truncate">{item.title}</span>
              </button>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
