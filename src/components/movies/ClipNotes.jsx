import React from 'react';

const Block = ({ title, empty, children }) => (
  <div className="rounded-card border border-border bg-card p-4">
    <h2 className="text-body font-medium text-foreground">{title}</h2>
    {children.length > 0
      ? <ul className="mt-2 divide-y divide-border">{children}</ul>
      : <p className="mt-1 text-control text-muted-foreground">{empty}</p>}
  </div>
);

/** The scenes planned for the open clip, and what the review of its code found. */
export default function ClipNotes({ job }) {
  return (
    <section className="grid items-start gap-4 sm:grid-cols-2">
      <Block title="Storyboard" empty="The storyboard for this page clip has not been generated yet.">
        {(job?.storyboard?.scenes || []).map((scene, index) => (
          <li key={scene.sceneId || index} className="py-2.5 text-control">
            <p className="flex items-center justify-between gap-3 font-medium text-foreground">
              <span className="min-w-0 break-words">{scene.sceneId || `Scene ${index + 1}`}</span>
              <span className="font-normal text-muted-foreground">{scene.estimatedSeconds || 0}s</span>
            </p>
            <p className="mt-0.5 text-muted-foreground">{scene.purpose || scene.visualGoal || 'Scene plan'}</p>
          </li>
        ))}
      </Block>
      <Block title="Review notes" empty="Render-safety review notes will appear after code generation.">
        {(job?.reviewNotes || []).slice(0, 4).map((note, index) => (
          <li key={`${note.location || 'note'}-${index}`} className="py-2.5 text-control text-foreground">{note.issue || note.suggestedFix || 'No review issue captured.'}</li>
        ))}
      </Block>
    </section>
  );
}
