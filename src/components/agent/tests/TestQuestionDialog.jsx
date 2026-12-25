import { useId, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { testErrorBody } from './testDisplay';

const BEHAVIORS = [
  { value: 'ANSWER', title: 'Answer it', help: 'The answer is in your Knowledge Base files.' },
  { value: 'NO_ANSWER', title: 'Say it can’t answer', help: 'It’s off-topic, or your files don’t cover it.' },
];

/** Adds a question, or edits one when draft.id is set. */
export default function TestQuestionDialog({ draft, onSave, onClose }) {
  const id = useId();
  const [question, setQuestion] = useState(draft.question || '');
  const [expectedBehavior, setExpectedBehavior] = useState(draft.expectedBehavior || 'ANSWER');
  const [expectedAnswer, setExpectedAnswer] = useState(draft.expectedAnswer || '');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const submitting = useRef(false);
  const questionInput = useRef(null);
  const answerInput = useRef(null);
  const editing = Boolean(draft.id);
  const needsAnswer = expectedBehavior === 'ANSWER';

  const fail = (next) => {
    setErrors(next);
    if (next.question) questionInput.current?.focus();
    else if (next.expectedAnswer) answerInput.current?.focus();
  };

  const submit = async (event) => {
    event.preventDefault();
    if (submitting.current) return;
    const missing = {};
    if (!question.trim()) missing.question = 'Enter a question.';
    if (needsAnswer && !expectedAnswer.trim()) missing.expectedAnswer = 'Enter the answer you expect.';
    if (Object.keys(missing).length) {
      fail(missing);
      return;
    }
    submitting.current = true;
    setSaving(true);
    setErrors({});
    try {
      await onSave(draft.id, {
        question: question.trim(),
        expectedBehavior,
        expectedAnswer: needsAnswer ? expectedAnswer.trim() : null,
      });
      onClose();
    } catch (error) {
      const body = testErrorBody(error);
      const next = {};
      for (const field of body.fields || []) next[field.path] = field.message;
      if (!next.question && !next.expectedAnswer) next.form = body.message || 'Couldn’t save the question. Try again.';
      fail(next);
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => { if (!open && !submitting.current) onClose(); }}>
      <DialogContent
        data-testid="test-question-dialog"
        className="max-h-[calc(100dvh-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-border bg-card p-5 text-foreground shadow-2xl sm:p-6"
        onOpenAutoFocus={(event) => {
          event.preventDefault();
          (draft.question && !draft.id && needsAnswer ? answerInput : questionInput).current?.focus();
        }}
      >
        <DialogClose asChild>
          <Button type="button" variant="ghost" size="icon" disabled={saving} className="absolute right-3 top-3 h-8 w-8" aria-label="Close question dialog">
            <X aria-hidden="true" className="h-4 w-4" />
          </Button>
        </DialogClose>
        <DialogHeader className="pr-6 !text-left">
          <DialogTitle>{editing ? 'Edit test question' : 'Add test question'}</DialogTitle>
          <DialogDescription className="text-muted-foreground">Write it the way a website visitor would ask it.</DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} noValidate className="mt-5 space-y-5">
          <div className="space-y-2">
            <Label htmlFor={`${id}-question`}>Question</Label>
            <Textarea ref={questionInput} id={`${id}-question`} data-testid="test-question-input" rows={2} maxLength={4000} value={question} disabled={saving}
              placeholder="e.g. How many days is the trek?" aria-invalid={Boolean(errors.question)} aria-describedby={errors.question ? `${id}-question-error` : undefined}
              onChange={(event) => { setQuestion(event.target.value); setErrors({}); }} />
            {errors.question && <p id={`${id}-question-error`} role="alert" className="text-xs text-destructive">{errors.question}</p>}
          </div>

          <fieldset className="space-y-2" disabled={saving}>
            <legend className="text-sm font-medium">What should the chatbot do?</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {BEHAVIORS.map((behavior) => (
                <label key={behavior.value} className={`flex cursor-pointer items-start gap-3 rounded-xl border p-3 ${expectedBehavior === behavior.value ? 'border-app-iris bg-app-iris/5' : 'border-border hover:bg-muted/60'}`}>
                  <input type="radio" name={`${id}-behavior`} value={behavior.value} aria-label={behavior.title} checked={expectedBehavior === behavior.value}
                    onChange={() => { setExpectedBehavior(behavior.value); setErrors({}); }} className="mt-0.5 h-4 w-4 accent-app-iris" />
                  <span className="min-w-0"><span className="block text-sm font-medium">{behavior.title}</span><span className="mt-0.5 block text-xs text-muted-foreground">{behavior.help}</span></span>
                </label>
              ))}
            </div>
          </fieldset>

          {needsAnswer && <div className="space-y-2">
            <Label htmlFor={`${id}-answer`}>Expected answer</Label>
            <Textarea ref={answerInput} id={`${id}-answer`} data-testid="test-answer-input" rows={3} maxLength={2000} value={expectedAnswer} disabled={saving}
              placeholder="e.g. 4 to 6 days" aria-invalid={Boolean(errors.expectedAnswer)} aria-describedby={`${id}-answer-help`}
              onChange={(event) => { setExpectedAnswer(event.target.value); setErrors({}); }} />
            <p id={`${id}-answer-help`} className="text-xs text-muted-foreground">Include only the facts that matter. The chatbot can use different words.</p>
            {errors.expectedAnswer && <p role="alert" className="text-xs text-destructive">{errors.expectedAnswer}</p>}
          </div>}

          {errors.form && <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive">{errors.form}</p>}
          <DialogFooter className="gap-2 sm:gap-0">
            <Button type="button" variant="outline" disabled={saving} data-testid="test-question-cancel" onClick={onClose}>Cancel</Button>
            <Button type="submit" disabled={saving} aria-busy={saving} data-testid="test-question-save">{saving ? 'Saving…' : 'Save question'}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
