import React from 'react';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { fieldClass, fieldHintClass, fieldLabelClass } from '@/components/create-book/fieldStyles';

const MAX_PROMPT = 500;
const modeClass = (active) => `text-control ${active ? 'font-medium text-foreground' : 'text-muted-foreground'}`;

/** Auto-generated chapters: for a baby journal, or from the writer's own description. */
const ChapterModePanel = ({ promptMode, onPromptModeChange, prompt, onPromptChange }) => (
  <div className="space-y-3">
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <span className={fieldLabelClass}>Chapter generation mode</span>
      <div className="flex items-center gap-2.5">
        <span className={modeClass(!promptMode)}>Baby Journal</span>
        <Switch id="prompt-mode" aria-label="Custom Prompt" checked={promptMode} onCheckedChange={onPromptModeChange} />
        <span className={modeClass(promptMode)}>Custom Prompt</span>
      </div>
    </div>
    {promptMode ? (
      <div>
        <label htmlFor="prompt" className={fieldLabelClass}>Describe your book idea</label>
        <Textarea
          id="prompt"
          value={prompt}
          onChange={(event) => {
            const { value } = event.target;
            if (value.length <= MAX_PROMPT) onPromptChange(value);
          }}
          placeholder="Describe your book idea, characters, plot, or theme... (e.g., A young wizard discovers he's a wizard on his 11th birthday...)"
          className={`mt-2 min-h-[110px] ${fieldClass}`}
          maxLength={MAX_PROMPT}
        />
        <p className={`mt-1 text-right ${fieldHintClass}`}>{prompt.length}/{MAX_PROMPT}</p>
      </div>
    ) : (
      <p className={fieldHintClass}>Chapters will be auto-generated for a baby journal (Pre-birth, First Month, Second Month, etc.)</p>
    )}
  </div>
);

export default ChapterModePanel;
