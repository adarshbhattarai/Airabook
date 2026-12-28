import { useEffect, useRef, useState } from 'react';
import { Loader2, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { SkeletonLines } from '@/components/ui/skeleton';
import { pillTabClass } from '@/components/ui/tabs';
import useWebsiteAgentTests, { isActiveRun } from '@/hooks/useWebsiteAgentTests';
import TestQuestionDeleteDialog from './TestQuestionDeleteDialog';
import TestQuestionDialog from './TestQuestionDialog';
import TestRunResults from './TestRunResults';
import { runOutcome, testErrorBody } from './testDisplay';

// Shown only while the list is empty. Nothing is saved until the person saves the filled-in form.
const SUGGESTIONS = [
  { question: 'What services do you offer?', expectedBehavior: 'ANSWER' },
  { question: 'How can I contact you?', expectedBehavior: 'ANSWER' },
  { question: 'What is the capital of France?', expectedBehavior: 'NO_ANSWER' },
];

export default function WebsiteAgentTests({ uid, accountId, active, getConfiguration }) {
  const [view, setView] = useState('questions');
  const [runId, setRunId] = useState(null);
  const [draft, setDraft] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [starting, setStarting] = useState(false);
  const [runError, setRunError] = useState('');
  const [announcement, setAnnouncement] = useState('');
  const watchedRun = useRef(null);
  const tests = useWebsiteAgentTests({ uid, accountId, runId, enabled: active });
  const { questions, questionLimit, questionsQuery, runsQuery, runQuery } = tests;
  const busy = starting || Boolean(tests.activeRun);
  const atLimit = questionLimit != null && questions.length >= questionLimit;

  const shownRun = runQuery.data;
  useEffect(() => {
    if (isActiveRun(shownRun)) {
      watchedRun.current = shownRun.id;
    } else if (shownRun && watchedRun.current === shownRun.id) {
      watchedRun.current = null;
      setAnnouncement(`Test finished. ${runOutcome(shownRun)}.`);
    }
  }, [shownRun]);

  const run = async () => {
    if (busy) return;
    setStarting(true);
    setRunError('');
    setAnnouncement('');
    try {
      const started = await tests.start(getConfiguration());
      setRunId(started.id);
      setView('results');
    } catch (error) {
      const body = testErrorBody(error);
      setRunError(body.fields?.[0]?.message || body.message || 'Couldn’t start the test. Try again in a minute.');
    } finally {
      setStarting(false);
    }
  };

  const loadFailed = (questionsQuery.isError && !questionsQuery.data) || (runsQuery.isError && !runsQuery.data);
  const viewButton = (name, label) => (
    <button type="button" aria-pressed={view === name} data-testid={`tests-view-${name}`} onClick={() => setView(name)}
      className={pillTabClass(view === name)}>{label}</button>
  );

  return (
    <div className="space-y-5">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 flex-1 basis-56">
            <h2 className="text-section">Test your chatbot</h2>
            <p className="mt-1 text-small text-muted-foreground">Asks every question below and checks the answers with AI. It uses the settings you’re editing, so you can test before you publish.</p>
          </div>
          <Button type="button" size="sm" className="gap-2" data-testid="run-tests" disabled={busy || questions.length === 0} onClick={() => void run()}>
            {busy ? <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" /> : <Play aria-hidden="true" className="h-4 w-4" />}{busy ? 'Running…' : 'Run tests'}
          </Button>
        </div>
        {runError && <p role="alert" className="mt-3 text-control text-destructive">{runError}</p>}
      </div>
      <p role="status" className="sr-only">{announcement}</p>

      {loadFailed ? <div role="alert" data-testid="tests-load-error" className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-destructive/30 p-4 text-control text-destructive">
        {testErrorBody(questionsQuery.error || runsQuery.error).message || 'Couldn’t load your chatbot tests. Try again in a minute.'}
        <Button type="button" variant="outline" size="sm" onClick={() => { void questionsQuery.refetch(); void runsQuery.refetch(); }}>Retry</Button>
      </div> : !questionsQuery.data || !runsQuery.data ? <SkeletonLines label="Loading your chatbot tests…" className="rounded-card border border-border p-3" /> : <>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div role="group" aria-label="Test view" className="flex gap-1">
            {viewButton('questions', `Questions (${questions.length})`)}
            {viewButton('results', 'Results')}
          </div>
          {view === 'questions' && <Button type="button" variant="outline" size="sm" className="gap-2" data-testid="add-test-question" disabled={atLimit} onClick={() => setDraft({})}>
            <Plus aria-hidden="true" className="h-4 w-4" />Add question
          </Button>}
        </div>

        {view === 'questions' && <>
          {atLimit && <p className="text-small text-muted-foreground">You’ve reached the limit of {questionLimit} questions. Delete one to add another.</p>}
          {questions.length === 0 ? <div className="rounded-card border border-dashed border-border p-4">
            <p className="text-control font-medium">No test questions yet</p>
            <p className="mt-1 text-small text-muted-foreground">Start with one of these, or add your own.</p>
            <ul className="mt-3 space-y-2">{SUGGESTIONS.map((suggestion) => <li key={suggestion.question}>
              <button type="button" data-testid="test-suggestion" onClick={() => setDraft(suggestion)} className="flex min-h-11 w-full items-center gap-2 rounded-control border border-border bg-card px-3 py-2 text-left text-control hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <Plus aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" /><span className="min-w-0 flex-1">{suggestion.question}</span>
                {suggestion.expectedBehavior === 'NO_ANSWER' && <span className="shrink-0 text-small text-muted-foreground">Shouldn’t answer</span>}
              </button>
            </li>)}</ul>
          </div> : <ul className="divide-y divide-border rounded-card border border-border">{questions.map((item) => <li key={item.id} data-testid="test-question" className="flex items-start gap-1 px-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="break-words text-control font-medium">{item.question}</p>
              <p className="mt-1 line-clamp-3 whitespace-pre-wrap break-words text-small text-muted-foreground">{item.expectedBehavior === 'NO_ANSWER' ? 'Should say it can’t answer' : `Expected: ${item.expectedAnswer}`}</p>
            </div>
            <Button type="button" variant="ghost" size="icon" className="h-control-sm w-control-sm shrink-0 text-muted-foreground" aria-label={`Edit “${item.question}”`} onClick={() => setDraft(item)}><Pencil aria-hidden="true" className="h-4 w-4" /></Button>
            <Button type="button" variant="ghost" size="icon" className="h-control-sm w-control-sm shrink-0 text-muted-foreground" aria-label={`Delete “${item.question}”`} onClick={() => setDeleting(item)}><Trash2 aria-hidden="true" className="h-4 w-4" /></Button>
          </li>)}</ul>}
        </>}
        {view === 'results' && <TestRunResults runs={tests.runs} runQuery={runQuery} selectedRunId={tests.selectedRunId} onSelectRun={setRunId} />}
      </>}

      {draft && <TestQuestionDialog draft={draft} onSave={tests.saveQuestion} onClose={() => setDraft(null)} />}
      {deleting && <TestQuestionDeleteDialog question={deleting} onDelete={tests.removeQuestion} onClose={() => setDeleting(null)} />}
    </div>
  );
}
