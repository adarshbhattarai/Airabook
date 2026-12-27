import React, { useRef, useState } from 'react';
import { Calendar } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { stripHtml } from '@/lib/pageUtils';
import { cleanReflectionHtml } from '@/lib/journalNote';
import JournalMedia, { MAX_JOURNAL_MEDIA } from './JournalMedia';
import JournalReflection, { ReflectionHeading } from './JournalReflection';
import './journal.css';

const MAX_REFLECTION_CHARS = 500;
const hasText = (value) => stripHtml(String(value || '')).length > 0;
const formatDate = (value) => {
  const date = new Date(`${value}T00:00`);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
};

function JournalReading({ content, reflections, items, onOpenPreview, onStartEditing }) {
  const title = String(content.title || '').trim();
  const written = reflections.filter(({ field }) => hasText(content[field]));
  // A page saved without a title is named "Untitled Page".
  const named = title && title !== 'Untitled Page';

  if (!named && !content.date && items.length === 0 && written.length === 0) {
    return (
      <article className="journal-page py-14 text-center">
        <h2 className="text-section text-foreground">This page is still empty</h2>
        {onStartEditing && (
          <>
            <p className="mb-5 mt-1.5 text-control text-muted-foreground">Add a title, a photo or a few words about the day.</p>
            <Button type="button" variant="appPrimary" onClick={onStartEditing}>Start writing</Button>
          </>
        )}
      </article>
    );
  }
  return (
    <article className="journal-page">
      {title && <h2 className="journal-title">{title}</h2>}
      {content.date && <p className="mt-2.5 text-body text-muted-foreground">{formatDate(content.date)}</p>}
      {items.length > 0 && <div className="mt-7"><JournalMedia items={items} readOnly onOpen={onOpenPreview} /></div>}
      <div className="mt-3.5">
        {written.map((section) => (
          <section key={section.id} className="journal-reflection" aria-label={section.question}>
            <ReflectionHeading who={section.label} />
            <div className="journal-text" dangerouslySetInnerHTML={{ __html: cleanReflectionHtml(content[section.field]) }} />
          </section>
        ))}
      </div>
    </article>
  );
}

/** A baby journal page. It takes the same props wherever a template page is shown. */
export default function JournalPage({
  template, content, mediaItems = [], onChange, readOnly = false, onStartEditing,
  onRewriteField, onSaveField, rewritePrompts = {}, onRewritePromptChange,
  rewriteBusyField = '', saveBusyField = '', pageSaving = false,
  onAddImages, onRemoveImage, onOpenMediaPicker, onOpenPreview,
}) {
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);
  const values = content || {};
  const section = (field) => template.sections.find((item) => item.field === field);
  const reflections = [section('dadNotes'), section('momNotes')];
  const items = mediaItems.filter((item) => item?.url).slice(0, MAX_JOURNAL_MEDIA);
  const update = (field, value) => onChange?.({ ...values, [field]: value });

  if (readOnly) {
    return <JournalReading content={values} reflections={reflections} items={items} onOpenPreview={onOpenPreview} onStartEditing={onStartEditing} />;
  }

  const addFiles = async (event) => {
    const files = Array.from(event.target.files || []).slice(0, MAX_JOURNAL_MEDIA - items.length);
    event.target.value = '';
    if (files.length === 0 || !onAddImages) return;
    setUploading(true);
    try {
      await onAddImages(files);
    } finally {
      setUploading(false);
    }
  };
  const title = section('title');

  return (
    <article className="journal-page">
      <div className="journal-heading">
        {/* The hidden copy of the text gives the field its height, so a long title wraps and is never cut. */}
        <div className="journal-title journal-title-field" data-value={values.title || ''}>
          <textarea
            rows={1}
            aria-label={title.label}
            placeholder={title.placeholder}
            value={values.title || ''}
            onChange={(event) => update('title', event.target.value.replace(/\n/g, ' '))}
            onKeyDown={(event) => { if (event.key === 'Enter') event.preventDefault(); }}
          />
        </div>
        <div className="journal-meta">
          <span className="journal-date">
            <Calendar aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span aria-hidden="true">{values.date ? formatDate(values.date) : 'Add a date'}</span>
            <input
              type="date"
              aria-label={section('date').label}
              value={values.date || ''}
              onChange={(event) => update('date', event.target.value)}
              onClick={(event) => { try { event.currentTarget.showPicker?.(); } catch { /* The browser opens it in its own way. */ } }}
            />
          </span>
          <p className="journal-title-tip text-tiny text-muted-foreground">{title.helperText}</p>
        </div>
      </div>

      <JournalMedia
        items={items}
        uploading={uploading}
        onAdd={() => (onOpenMediaPicker ? onOpenMediaPicker() : fileInputRef.current?.click())}
        onOpen={onOpenPreview}
        onRemove={onRemoveImage}
      />
      <input ref={fileInputRef} type="file" accept="image/*,video/*" multiple className="hidden" onChange={addFiles} />

      <p className="mt-7 text-body text-muted-foreground">What happened, how did your baby respond, and how did it make you feel?</p>

      {reflections.map(({ field, ...item }) => (
        <JournalReflection
          key={field}
          section={item}
          value={values[field]}
          onChange={(value) => update(field, value)}
          maxChars={MAX_REFLECTION_CHARS}
          canRewrite={typeof onRewriteField === 'function'}
          rewritePrompt={rewritePrompts[field] || ''}
          onRewritePromptChange={(value) => onRewritePromptChange?.(field, value)}
          onRewrite={(prompt) => onRewriteField(field, prompt)}
          rewriteBusy={rewriteBusyField === field}
          canSave={typeof onSaveField === 'function'}
          onSave={() => onSaveField(field)}
          saveBusy={pageSaving || saveBusyField === field}
        />
      ))}
    </article>
  );
}
