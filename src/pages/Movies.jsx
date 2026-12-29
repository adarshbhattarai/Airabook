import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, Clapperboard, Film, PencilLine, Plus } from 'lucide-react';
import AppLoader from '@/components/app/AppLoader';
import { EmptyState } from '@/components/app/PageStates';
import PageTitle, { PageContent } from '@/components/app/PageTitle';
import BookVideos from '@/components/movies/BookVideos';
import ClipEditor from '@/components/movies/ClipEditor';
import ClipStrip from '@/components/movies/ClipStrip';
import CreateMovieDialog from '@/components/movies/CreateMovieDialog';
import MovieLibrary from '@/components/movies/MovieLibrary';
import MovieNotice from '@/components/movies/MovieNotice';
import MoviePreview from '@/components/movies/MoviePreview';
import { useClipActions } from '@/components/movies/useClipActions';
import { useMovieWorkspace } from '@/components/movies/useMovieWorkspace';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/context/AuthContext';
import { useLibraryTab } from '@/hooks/useLibraryTab';
import { useMovieFormats } from '@/hooks/useMovies';
import { normalizeBooks, stripHtml } from '@/lib/movieClips';
import { movieUrl } from '@/lib/movies';

const Movies = () => {
  const { appUser, appLoading } = useAuth();
  const navigate = useNavigate();
  const books = useMemo(() => normalizeBooks(appUser), [appUser]);
  const workspace = useMovieWorkspace(books);
  const {
    searchParams, setSearchParams, editing, selectedBookId, selectedBook, selectedPage, selectedJob,
    jobs, jobByPageId, pages, loadingJobs, loadingStructure, error,
    handleSelectPage, setCreatingVideo, openClipEditor, handleBackToLibrary,
  } = workspace;
  const [tab] = useLibraryTab();
  const [showClips, setShowClips] = useState(false);
  const formats = useMovieFormats().data;
  const videosAvailable = formats?.available === true;
  // An older server can only make a movie from a book.
  const ideasAvailable = videosAvailable && formats.promptAvailable === true;
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [createBookId, setCreateBookId] = useState('');
  const [moviePrompt, setMoviePrompt] = useState('');
  const actions = useClipActions(workspace, moviePrompt);

  const latestWarning = selectedJob?.warnings?.[0] || '';
  const movieWorkspaceTitle = stripHtml(selectedPage?.title)
    || stripHtml(selectedBook?.title)
    || 'Movie workspace';

  const handleOpenCreateModal = () => {
    setCreateBookId(selectedBookId || books[0]?.bookId || '');
    setCreateModalOpen(true);
  };

  const handleCreateMovie = () => {
    if (!createBookId) return;
    setCreateModalOpen(false);
    setSearchParams({ bookId: createBookId, create: 'video' });
  };

  // A book without page clips starts with its narrated videos only, so there is one clear thing to do.
  const clipsTucked = !editing && !showClips && !error && videosAvailable && jobs.length === 0;
  const renderedCount = pages.filter(page => jobByPageId.get(page.id)?.previewUrl).length;

  if (appLoading) return <AppLoader />;

  if (!books.length || !selectedBookId) {
    const isPublic = tab === 'public';
    return (
      <PageContent>
        <div data-testid="movies-landing-shell">
          <PageTitle
            title={isPublic ? 'Public movies' : 'Movie library'}
            description={isPublic ? 'Movies people have published.' : `Play a finished movie, or make a new one from ${ideasAvailable ? 'an idea or a book' : 'a book'}.`}
            actions={(books.length > 0 || ideasAvailable) && (
              <Button variant="appPrimary" onClick={handleOpenCreateModal} data-testid="movies-create-new">
                <Plus aria-hidden="true" className="mr-1.5 h-4 w-4" />Create new movie
              </Button>
            )}
          />
          <MovieLibrary
            ownedEmpty={!books.length && (ideasAvailable ? (
              <EmptyState data-testid="movies-first-idea" icon={Clapperboard} title="Make your first movie"
                description="Describe an idea and Airabook plans the scenes, the voice and the price. Nothing is charged before you approve.">
                <Button variant="appPrimary" onClick={handleOpenCreateModal}>Describe an idea</Button>
              </EmptyState>
            ) : (
              <EmptyState
                data-testid="movies-empty-state"
                icon={Clapperboard}
                title="Movies will appear when you have a book"
                description="Create your first book, add page content, and then generate page clips from the Movies workspace."
              >
                <Button variant="appPrimary" onClick={() => navigate('/create-book')}>Create your first book</Button>
              </EmptyState>
            ))}
          />
        </div>
        <CreateMovieDialog
          open={createModalOpen} onOpenChange={setCreateModalOpen} books={books}
          bookId={createBookId} onBookIdChange={setCreateBookId}
          prompt={moviePrompt} onPromptChange={setMoviePrompt} onCreate={handleCreateMovie}
          formats={ideasAvailable ? formats : null} onCreated={(movie) => navigate(movieUrl(movie.bookId, movie.movieId))}
        />
      </PageContent>
    );
  }

  const bookTitle = selectedBook?.title || 'Movie';
  const headerButton = editing ? (
    <Button variant="outline" data-testid="movies-tab-movie" onClick={() => setSearchParams({ bookId: selectedBookId })}>
      <Film aria-hidden="true" className="mr-1.5 h-4 w-4" />Movie preview
    </Button>
  ) : (
    <Button variant={videosAvailable ? 'outline' : 'appPrimary'} data-testid="movies-tab-prompt" disabled={!pages.length || loadingJobs} onClick={() => handleSelectPage(pages[0].chapterId, pages[0].id)}>
      <PencilLine aria-hidden="true" className="mr-1.5 h-4 w-4" />Edit clips
    </Button>
  );

  return (
    <PageContent>
      <div data-testid="movies-workspace-shell">
        <Button variant="ghost" size="sm" onClick={handleBackToLibrary} className="-ml-2.5 mb-3 gap-1.5 text-muted-foreground">
          <ArrowLeft aria-hidden="true" className="h-4 w-4" />Movie library
        </Button>
        <PageTitle
          title={editing ? movieWorkspaceTitle : bookTitle}
          description={editing ? `Clip editor · ${selectedBook?.title || 'Book movie'}` : !clipsTucked && `${renderedCount} of ${pages.length} clips rendered`}
          actions={!clipsTucked && <div data-testid="movies-editor-tabs">{headerButton}</div>}
        />
        <div className="space-y-5">
          {!editing && (
            <BookVideos
              bookId={selectedBookId}
              bookTitle={selectedBook?.title}
              instruction={moviePrompt}
              creating={searchParams.get('create') === 'video'}
              onCreatingChange={setCreatingVideo}
              onUnavailable={openClipEditor}
            />
          )}
          {clipsTucked && (
            <section className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-border bg-card p-4" data-testid="movies-clips-tucked">
              <div>
                <h2 className="text-body font-medium text-foreground">Clip of one page</h2>
                <p className="text-control text-muted-foreground">Pick a page and make a single clip from it.</p>
              </div>
              <Button variant="outline" onClick={() => setShowClips(true)} data-testid="movies-show-clips">Choose a page</Button>
            </section>
          )}
          {!clipsTucked && (
            <section className="space-y-4" data-testid="movies-preview-panel">
              {error && <MovieNotice role="alert">{error}</MovieNotice>}
              {editing && selectedJob?.latestError && <MovieNotice role="alert">{selectedJob.latestError}</MovieNotice>}
              {editing && latestWarning && <MovieNotice tone="warning">{latestWarning}</MovieNotice>}
              {editing ? <ClipEditor workspace={workspace} actions={actions} /> : (
                <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
                  <MoviePreview key={selectedBookId} pages={pages} jobsByPage={jobByPageId} cover={selectedBook?.coverImage} loading={loadingJobs || loadingStructure} onEdit={handleSelectPage} />
                  <ClipStrip workspace={workspace} />
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </PageContent>
  );
};

export default Movies;
