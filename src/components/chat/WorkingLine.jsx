import React, { useEffect, useState } from 'react';
import { WORD_SECONDS, WORKING_WORDS, nextWorkingWord } from '@/components/chat/workingWords';

/** One changing word, last on its line so nothing beside it moves. Hidden from screen readers. */
export const WorkingWord = () => {
  const [word, setWord] = useState(WORKING_WORDS[0]);

  useEffect(() => {
    const timer = setInterval(() => setWord(nextWorkingWord), WORD_SECONDS * 1000);
    return () => clearInterval(timer);
  }, []);

  return (
    <span aria-hidden="true" data-testid="chat-working-word" className="whitespace-nowrap">
      <span key={word} className="chat-working-word inline-block">{word}…</span>
    </span>
  );
};

/** What screen readers hear, once, while an answer is being made. */
export const WorkingAnnouncement = () => <span role="status" className="sr-only">Aira is working</span>;

/** The quiet line while an answer is being made. `status` is a step the app really knows, and replaces the words. */
const WorkingLine = ({ status = '' }) => (
  status ? (
    <p role="status" className="text-control leading-6 text-muted-foreground">{status}</p>
  ) : (
    <div data-testid="chat-working" className="flex min-h-6 items-center gap-1.5 text-control leading-6 text-muted-foreground">
      <span aria-hidden="true" className="flex h-3.5 w-3.5 shrink-0 items-center justify-center">
        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-current motion-reduce:animate-none" />
      </span>
      <WorkingWord />
      <WorkingAnnouncement />
    </div>
  )
);

export default WorkingLine;
