import React from 'react';
import { BookOpen, Film, Loader2 } from 'lucide-react';
import PageEditor from '@/components/PageEditor';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useBookFont } from '@/hooks/useBookFont';
import { activeClipStatus, directClipTitles } from '@/lib/movieClips';

const Placeholder = ({ icon: Icon, spin, title, hint, ...props }) => (
  <div className="flex aspect-video min-h-52 w-full flex-col items-center justify-center rounded-card border border-border bg-muted/40 px-6 text-center">
    <Icon aria-hidden="true" className={`h-6 w-6 text-muted-foreground ${spin ? 'animate-spin' : ''}`} />
    <p className="mt-3 text-body font-medium text-foreground" {...props}>{title}</p>
    {hint && <p className="mt-1 max-w-sm text-small text-muted-foreground">{hint}</p>}
  </div>
);

const clipTitle = (job, directClip) => {
  if (directClip) return directClipTitles[job.status];
  return job?.status === 'RENDERING' ? 'Rendering is in progress' : 'No preview yet';
};

/** The clip of the open page, or the page it is made from. `actions` sits at the end of the tab row. */
export default function ClipPreview({ workspace, actions }) {
  useBookFont();
  const { activeEditorTab, setActiveEditorTab, selectedBookId, selectedChapterId, selectedPage, selectedJob, directClip } = workspace;
  return (
    <Tabs variant="pill" value={activeEditorTab} onValueChange={setActiveEditorTab} className="min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <TabsList aria-label="Clip or page">
          <TabsTrigger value="movie" data-testid="movies-editor-movie"><Film aria-hidden="true" className="h-4 w-4" />Clip</TabsTrigger>
          <TabsTrigger value="page" data-testid="movies-editor-page"><BookOpen aria-hidden="true" className="h-4 w-4" />Source page</TabsTrigger>
        </TabsList>
        {actions}
      </div>
      <TabsContent value="movie" className="pt-3">
        {activeEditorTab === 'movie' && (selectedJob?.previewUrl ? (
          <video key={selectedJob.previewUrl} src={selectedJob.previewUrl} data-testid="movies-video-preview" controls className="aspect-video w-full rounded-card bg-black" />
        ) : (
          <Placeholder role="status" icon={activeClipStatus(selectedJob?.status) ? Loader2 : Film} spin={activeClipStatus(selectedJob?.status)}
            title={clipTitle(selectedJob, directClip)}
            hint={!directClip && (selectedJob ? 'Use Render clip to build the updated video.' : 'Open Clip settings to generate the first draft for this page.')} />
        ))}
      </TabsContent>
      <TabsContent value="page" className="pt-3">
        {activeEditorTab === 'page' && (selectedPage ? (
          <div className="overflow-hidden rounded-card border border-border bg-muted/40 p-3">
            <PageEditor
              bookId={selectedBookId}
              chapterId={selectedChapterId}
              page={selectedPage}
              pageIndex={0}
              totalPages={1}
              pages={[selectedPage]}
              chapterTitle={selectedPage?.chapter?.title || ''}
              layoutMode="standard"
              standardPageHeightPx={720}
              readOnly
              canUploadMedia={false}
              canCreateVideo={false}
            />
          </div>
        ) : <Placeholder icon={BookOpen} title="No page selected" hint="Choose a page from the clip list to preview it here." />)}
      </TabsContent>
    </Tabs>
  );
}
