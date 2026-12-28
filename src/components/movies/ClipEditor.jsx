import React from 'react';
import { SlidersHorizontal } from 'lucide-react';
import ClipInspector from '@/components/movies/ClipInspector';
import ClipNotes from '@/components/movies/ClipNotes';
import ClipPreview from '@/components/movies/ClipPreview';
import ClipStrip from '@/components/movies/ClipStrip';
import { Button } from '@/components/ui/button';

/** One page clip: its preview, with its settings and the other clips of the book beside it. */
export default function ClipEditor({ workspace, actions }) {
  const { inspectorOpen, setInspectorOpen, activeInspectorTab, setActiveInspectorTab, selectedJob, directClip } = workspace;
  const settings = (
    <Button
      variant={inspectorOpen && activeInspectorTab === 'prompt' ? 'secondary' : 'outline'}
      size="sm"
      onClick={() => {
        setInspectorOpen(true);
        setActiveInspectorTab('prompt');
      }}
      data-testid="movies-tab-prompt"
      className="max-sm:px-2"
    >
      <SlidersHorizontal aria-hidden="true" className="mr-1.5 h-4 w-4" />Clip settings
    </Button>
  );
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_344px] lg:grid-rows-[auto_1fr]">
      <ClipPreview workspace={workspace} actions={settings} />
      <div className="min-w-0 space-y-4 lg:row-span-2">
        <ClipInspector workspace={workspace} actions={actions} />
        <ClipStrip workspace={workspace} />
      </div>
      {!directClip && <ClipNotes job={selectedJob} />}
    </div>
  );
}
