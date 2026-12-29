import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Helmet } from 'react-helmet';
import { ArrowLeft, Link2, Loader2 } from 'lucide-react';
import BookReader from '@/components/publish/BookReader';
import MoviePlayer from '@/components/publish/MoviePlayer';
import { LoadError, Status } from '@/components/publish/publicationParts';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/context/AuthContext';
import { useBookFont } from '@/hooks/useBookFont';
import { publicationLength } from '@/lib/publications';
import { getPublication } from '@/services/publicationsService';

/** The public page of a published book or movie. Opens without an account. */
export default function Publication() {
  useBookFont();
  const { publicationId } = useParams();
  const { user } = useAuth();
  const { toast } = useToast();
  const publicList = publicationId.startsWith('movie_') ? { to: '/movies?tab=public', label: 'Public movies' } : { to: '/books?tab=public', label: 'Public books' };
  const { data: publication, isPending, isFetching, isError, refetch } = useQuery({
    queryKey: ['publication', publicationId],
    queryFn: () => getPublication(publicationId),
  });

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${window.location.pathname}`);
      toast({ title: 'Link copied' });
    } catch {
      toast({ title: 'The link could not be copied', description: 'Copy it from the address bar instead.', variant: 'destructive' });
    }
  };

  const heading = publication && (
    <header>
      <h1 className="text-balance text-[32px] font-semibold leading-tight tracking-[-0.02em] [overflow-wrap:anywhere] sm:text-[40px]">{publication.title}</h1>
      <p className="mt-3 text-control text-muted-foreground">
        {publication.kind === 'movie' ? 'Movie' : 'Book'} by {publication.authorName} · {publicationLength(publication.kind, publication.partCount)}
      </p>
      {publication.description && <p className="mt-4 text-[17px] leading-7">{publication.description}</p>}
    </header>
  );

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-20 border-b border-border bg-background">
        <div className="mx-auto flex h-14 max-w-[1000px] items-center justify-between gap-4 px-4 sm:px-8">
          {user ? (
            <Button asChild variant="ghost" className="-ml-3">
              <Link to={publicList.to}><ArrowLeft aria-hidden="true" className="mr-2 h-4 w-4" />{publicList.label}</Link>
            </Button>
          ) : <Link to="/" className="text-section text-foreground">Airabook</Link>}
          <div className="flex items-center gap-2">
            {publication && (
              <Button type="button" variant="outline" onClick={copyLink} data-testid="publication-copy-link">
                <Link2 aria-hidden="true" className="mr-2 h-4 w-4" />Copy link
              </Button>
            )}
            {!user && <Button asChild><Link to="/signup">Make your own</Link></Button>}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-24 pt-10 sm:px-8 sm:pt-14">
        {isPending ? <Status><Loader2 className="h-4 w-4 animate-spin" />Loading…</Status>
          : isError ? <LoadError message="This couldn't be loaded." retry={refetch} />
            : !publication ? (
              <div className="py-20 text-center" data-testid="publication-missing">
                <h1 className="text-title">This isn't public</h1>
                <p className="mt-1.5 text-control text-muted-foreground">Its author may have made it private or deleted it.</p>
              </div>
            ) : (
              <>
                <Helmet>
                  <title>{`${publication.title} by ${publication.authorName} | Airabook`}</title>
                  {publication.description && <meta name="description" content={publication.description} />}
                </Helmet>
                {publication.kind === 'movie' ? (
                  <div className="mx-auto max-w-[936px]">
                    {heading}
                    <MoviePlayer key={publication.versionId} publication={publication} reload={refetch} />
                  </div>
                ) : (
                  <BookReader key={publication.versionId} publication={publication} reload={refetch} reloading={isFetching}>{heading}</BookReader>
                )}
              </>
            )}
      </main>
    </div>
  );
}
