import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import ReactQuill from 'react-quill';
import 'react-quill/dist/quill.snow.css';
import { ChevronDown, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { stripHtml } from '@/lib/pageUtils';
import { reflectionHtml } from '@/lib/journalNote';
import './journal.css';

const FORMATS = ['bold', 'italic', 'underline', 'list', 'bullet', 'color', 'background'];
const REWRITE_OPTIONS = ['Improve clarity', 'Make it concise', 'Fix grammar', 'Expand this', 'Translate to Nepali'];

// Quill fills in the icons and turns the two selects into colour menus, so React must never render this again.
const FormatTools = React.memo(function FormatTools({ id, who }) {
  const ref = useRef(null);
  useEffect(() => {
    // The writing area below sets the tools up first. Its colour menus come without a name.
    [['color', 'Text color'], ['background', 'Highlight']].forEach(([name, label]) => {
      const menu = ref.current?.querySelector(`.ql-picker.ql-${name} .ql-picker-label`);
      menu?.setAttribute('aria-label', label);
      menu?.setAttribute('title', label);
    });
  }, []);
  return (
    // Pressing a tool must not take the cursor out of the text.
    <div id={id} ref={ref} className="journal-tools" role="group" aria-label={`Format ${who}'s reflection`} onMouseDown={(event) => event.preventDefault()}>
      <button type="button" className="ql-bold" aria-label="Bold" title="Bold" />
      <button type="button" className="ql-italic" aria-label="Italic" title="Italic" />
      <button type="button" className="ql-underline" aria-label="Underline" title="Underline" />
      <button type="button" className="ql-list" value="ordered" aria-label="Numbered list" title="Numbered list" />
      <button type="button" className="ql-list" value="bullet" aria-label="Bulleted list" title="Bulleted list" />
      <span><select className="ql-color" aria-label="Text color" /></span>
      <span><select className="ql-background" aria-label="Highlight" /></span>
      <button type="button" className="ql-clean" aria-label="Clear formatting" title="Clear formatting" />
    </div>
  );
});

export function ReflectionHeading({ who, children }) {
  return (
    <div className="journal-reflection-heading">
      <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-muted text-tiny font-semibold text-muted-foreground">{who[0]}</span>
      <h3 className="mr-auto text-body font-semibold text-foreground">{who}</h3>
      {children}
    </div>
  );
}

/** One parent's part of a baby journal page. */
export default function JournalReflection({
  section, value, onChange, maxChars,
  canRewrite, rewritePrompt, onRewritePromptChange, onRewrite, rewriteBusy,
  canSave, onSave, saveBusy,
}) {
  const who = section.label;
  const toolsId = `journal-tools-${useId().replace(/\W/g, '')}`;
  const modules = useMemo(() => ({ toolbar: { container: `#${toolsId}` } }), [toolsId]);
  const [rewriteOpen, setRewriteOpen] = useState(false);
  const editorRef = useRef(null);
  const count = stripHtml(String(value || '')).length;
  const over = count - maxChars;

  useEffect(() => {
    editorRef.current?.getEditor().root.setAttribute('aria-label', `${who}'s reflection`);
    editorRef.current?.getEditor().root.setAttribute('role', 'textbox');
    editorRef.current?.getEditor().root.setAttribute('aria-multiline', 'true');
  }, [who]);

  return (
    <section className="journal-reflection" aria-label={section.question}>
      <ReflectionHeading who={who}>
        <FormatTools id={toolsId} who={who} />
        {canRewrite && (
          <div className="flex shrink-0 items-center">
            <Button type="button" variant="ghost" size="sm" className="journal-control px-2" title={rewritePrompt || undefined} onClick={() => onRewrite(rewritePrompt)} disabled={rewriteBusy || saveBusy}>
              <Sparkles aria-hidden="true" className="mr-1.5 h-4 w-4" />{rewriteBusy ? 'Rewriting...' : 'Rewrite'}
            </Button>
            <Button type="button" variant="ghost" size="sm" className="journal-control w-7 px-0" aria-label="Rewrite options" title="Rewrite options" aria-expanded={rewriteOpen} onClick={() => setRewriteOpen((open) => !open)}>
              <ChevronDown aria-hidden="true" className={cn('h-4 w-4 transition-transform', rewriteOpen && 'rotate-180')} />
            </Button>
          </div>
        )}
      </ReflectionHeading>
      {rewriteOpen && (
        <div className="mt-3 space-y-2">
          <Input aria-label="Rewrite instruction" value={rewritePrompt} onChange={(event) => onRewritePromptChange(event.target.value)} placeholder="Rewrite instruction (e.g., translate to Nepali, improve clarity)" />
          <div className="flex flex-wrap gap-1.5">
            {REWRITE_OPTIONS.map((option) => (
              <Button key={option} type="button" size="sm" variant={rewritePrompt === option ? 'secondary' : 'outline'} aria-pressed={rewritePrompt === option} className="journal-control" onClick={() => onRewritePromptChange(option)}>{option}</Button>
            ))}
          </div>
        </div>
      )}
      <ReactQuill
        ref={editorRef}
        className="journal-writing"
        theme="snow"
        value={reflectionHtml(value)}
        onChange={onChange}
        modules={modules}
        formats={FORMATS}
        placeholder={section.placeholder}
      />
      <div className="journal-reflection-footer text-tiny text-muted-foreground">
        <span className={cn('shrink-0 tabular-nums', over > 0 ? 'font-medium text-destructive' : 'journal-quiet')}>
          {over > 0 ? `Over by ${over}` : `${count} of ${maxChars}`}
        </span>
        <span className="journal-quiet min-w-0 flex-1">{section.guidance}</span>
        {canSave && (
          <Button type="button" variant="ghost" size="sm" className="journal-quiet journal-control shrink-0 px-2" aria-label={`Save ${who}'s reflection`} onClick={onSave} disabled={saveBusy || rewriteBusy || over > 0}>
            {saveBusy ? 'Saving...' : 'Save'}
          </Button>
        )}
      </div>
    </section>
  );
}
