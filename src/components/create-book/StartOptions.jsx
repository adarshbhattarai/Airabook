import React from 'react';
import { BookOpen, FileText, Sparkles } from 'lucide-react';
import { fieldLabelClass } from '@/components/create-book/fieldStyles';
import { choiceClass } from '@/lib/movieClips';

const OPTIONS = [
  { type: 0, title: 'Auto-generate Chapters', hint: 'Start with a list of chapters', icon: Sparkles },
  { type: 1, title: 'Start Blank', hint: 'Add your own chapters', icon: BookOpen },
  { type: 2, title: 'From a PDF', hint: 'Turn a PDF into a book', icon: FileText, testId: 'create-book-from-pdf' },
];

/** The three ways to start a book, as cards. */
const StartOptions = ({ value, onSelect }) => (
  <div role="group" aria-labelledby="creation-type">
    <p id="creation-type" className={fieldLabelClass}>How would you like to start?</p>
    <div className="mt-2 grid gap-2.5 sm:grid-cols-3">
      {OPTIONS.map(({ type, title, hint, icon: Icon, testId }) => (
        <button
          key={type}
          type="button"
          aria-pressed={value === type}
          data-testid={testId}
          className={`flex items-start gap-3 sm:block ${choiceClass(value === type)}`}
          onClick={() => onSelect(type)}
        >
          <Icon aria-hidden="true" className="mt-px h-icon-lg w-icon-lg shrink-0 text-muted-foreground sm:mb-2" />
          <span>
            <span className="block text-control font-medium text-foreground">{title}</span>
            <span className="mt-0.5 block text-small text-muted-foreground">{hint}</span>
          </span>
        </button>
      ))}
    </div>
  </div>
);

export default StartOptions;
