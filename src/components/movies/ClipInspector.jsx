import React from 'react';
import { useNavigate } from 'react-router-dom';
import { Clapperboard, HelpCircle, Loader2, PlayCircle, Wand2, X } from 'lucide-react';
import MovieStatusPill from '@/components/movies/MovieStatusPill';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { activeClipStatus, buildPagePath, clipStatus, directClipTitles } from '@/lib/movieClips';

const panel = 'rounded-card border border-border bg-card';
const Icon = ({ as: Glyph, busy }) => (busy
  ? <Loader2 aria-hidden="true" className="mr-2 h-4 w-4 animate-spin" />
  : <Glyph aria-hidden="true" className="mr-2 h-4 w-4" />);

const PromptTab = ({ workspace, actions, openPage }) => {
  const {
    selectedBookId, selectedChapterId, selectedPageId, selectedJob, loadingJobs, promptHistory,
    revisionInstruction, setRevisionInstruction, promptHelpOpen, setPromptHelpOpen,
  } = workspace;
  const { submitting, handleCreateClip, handleRevise } = actions;
  return (
    <>
      <div className="flex items-center gap-1">
        <h2 className="text-body font-medium text-foreground">What would you like to update?</h2>
        <Button variant="ghost" size="icon" aria-label="Prompt help" aria-expanded={promptHelpOpen} onClick={() => setPromptHelpOpen((open) => !open)} className="h-7 w-7 text-muted-foreground">
          <HelpCircle aria-hidden="true" className="h-4 w-4" />
        </Button>
      </div>
      <p className="mt-0.5 text-small text-muted-foreground">Send one clear instruction, then render the new draft to see it in the movie.</p>
      {promptHelpOpen && (
        <p className="mt-3 rounded-control border border-border bg-muted/40 px-3 py-2 text-small text-foreground" role="note">
          Describe one visual, pacing, text, or animation change. Airabook will revise the current clip draft without needing a second prompt field.
        </p>
      )}
      {promptHistory.length > 0 && (
        <div className="mt-3 max-h-40 space-y-2 overflow-y-auto" aria-label="Recent clip instructions">
          {promptHistory.slice(-3).map((instruction, index) => (
            <p key={`${instruction}-${index}`} className="ml-6 break-words rounded-control bg-selected px-3 py-2 text-small text-foreground">{instruction}</p>
          ))}
        </div>
      )}
      <Label htmlFor="movies-page-prompt" className="sr-only">Clip instruction</Label>
      <Textarea id="movies-page-prompt" value={revisionInstruction} onChange={(event) => setRevisionInstruction(event.target.value)}
        placeholder="Example: Slow down the title animation and make the labels easier to read."
        className="mt-3 min-h-[110px] resize-none" data-testid="movies-revision-input" />
      {selectedJob ? (
        <Button variant="appPrimary" onClick={handleRevise} disabled={submitting || activeClipStatus(selectedJob.status) || !revisionInstruction.trim()} data-testid="movies-revision-submit" className="mt-3 w-full">
          <Icon as={Wand2} busy={submitting} />Update clip draft
        </Button>
      ) : (
        <Button variant="appPrimary" onClick={handleCreateClip} disabled={loadingJobs || submitting || !selectedBookId || !selectedChapterId || !selectedPageId} data-testid="movies-generate-page-clip" className="mt-3 w-full">
          <Icon as={Clapperboard} busy={submitting} />Generate page clip
        </Button>
      )}
      <Button variant="ghost" onClick={openPage} disabled={!selectedBookId} className="mt-1.5 w-full text-muted-foreground">Open page in book</Button>
    </>
  );
};

const CodeTab = ({ workspace, actions }) => {
  const { selectedJob, manimCode, setManimCode } = workspace;
  return (
    <>
      <Label htmlFor="movies-manim-code">Manim Python code</Label>
      <Textarea id="movies-manim-code" value={manimCode} onChange={(event) => setManimCode(event.target.value)}
        className="mt-2 min-h-[300px] resize-y font-mono text-tiny" maxLength={60000} spellCheck={false} />
      <Button variant="appPrimary" onClick={actions.handleSaveCode} className="mt-3 w-full"
        disabled={actions.submitting || activeClipStatus(selectedJob.status) || !manimCode.trim() || manimCode === selectedJob.manimCode}>
        Save code
      </Button>
    </>
  );
};

const renderLabel = (job) => {
  if (job?.status === 'RENDERING') return 'Rendering clip…';
  return job?.previewUrl ? 'Re-render clip' : 'Render clip';
};

const RenderTab = ({ workspace, actions }) => {
  const { selectedJob, selectedJobId } = workspace;
  return (
    <>
      <h2 className="text-body font-medium text-foreground">Render the latest changes</h2>
      <p className="mt-0.5 text-small text-muted-foreground">Rendering may take a while. Live status stays here, and the updated video appears in the preview when it is ready.</p>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-y border-border py-3 text-control text-foreground">
        <span>{selectedJob ? 'Clip status' : 'No clip draft yet'}</span>
        {selectedJob && <MovieStatusPill status={clipStatus(selectedJob.status)} />}
      </div>
      <Button variant="appPrimary" onClick={actions.handleRender} disabled={actions.submitting || !selectedJobId || activeClipStatus(selectedJob?.status)} data-testid="movies-render-button" className="mt-3 w-full">
        <Icon as={PlayCircle} busy={selectedJob?.status === 'RENDERING'} />{renderLabel(selectedJob)}
      </Button>
      {selectedJob?.previewUrl && <p className="mt-3 text-center text-small text-muted-foreground">A rendered preview is available in the movie player.</p>}
    </>
  );
};

/** The panel beside the clip: change the draft, edit its code, or render it. A generated video only shows its request. */
export default function ClipInspector({ workspace, actions }) {
  const navigate = useNavigate();
  const { selectedBookId, selectedChapterId, selectedPageId, selectedJob, directClip, inspectorOpen, setInspectorOpen, activeInspectorTab, setActiveInspectorTab } = workspace;
  const openPage = () => navigate(buildPagePath({ bookId: selectedBookId, chapterId: selectedChapterId, pageId: selectedPageId }));

  if (!inspectorOpen) return null;
  if (directClip) {
    return (
      <aside className={`${panel} p-4`} data-testid="movies-direct-clip">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-body font-medium text-foreground">{selectedJob.model === 'veo' ? 'Google Veo' : selectedJob.model}</h2>
          <MovieStatusPill status={{ ...clipStatus(selectedJob.status), label: directClipTitles[selectedJob.status] }} />
        </div>
        {selectedJob.instruction && <p className="mt-2 break-words text-control text-muted-foreground">{selectedJob.instruction}</p>}
        <Button variant="outline" onClick={openPage} className="mt-4 w-full">Open page in book</Button>
      </aside>
    );
  }

  const hasCode = Boolean(selectedJob?.manimCode);
  // The render tab also stands in for the code tab of a clip that has no code.
  const tab = activeInspectorTab === 'prompt' || (activeInspectorTab === 'code' && hasCode) ? activeInspectorTab : 'render';
  return (
    <aside className={panel} data-testid="movies-right-inspector">
      <Tabs value={tab} onValueChange={setActiveInspectorTab}>
        <div className="flex items-center justify-between gap-2 border-b border-border pl-4 pr-2">
          <TabsList aria-label="Clip settings" className="gap-4 border-b-0">
            <TabsTrigger value="prompt" data-testid="movies-inspector-prompt" className="py-2.5">Edit draft</TabsTrigger>
            {hasCode && <TabsTrigger value="code" data-testid="movies-inspector-code" className="py-2.5">Code</TabsTrigger>}
            <TabsTrigger value="render" data-testid="movies-inspector-render" className="py-2.5">Render clip</TabsTrigger>
          </TabsList>
          <Button variant="ghost" size="icon" onClick={() => setInspectorOpen(false)} aria-label="Close prompt panel" className="h-7 w-7 text-muted-foreground">
            <X aria-hidden="true" className="h-4 w-4" />
          </Button>
        </div>
        <TabsContent value={tab} className="p-4">
          {tab === 'prompt' && <PromptTab workspace={workspace} actions={actions} openPage={openPage} />}
          {tab === 'code' && <CodeTab workspace={workspace} actions={actions} />}
          {tab === 'render' && <RenderTab workspace={workspace} actions={actions} />}
        </TabsContent>
      </Tabs>
    </aside>
  );
}
