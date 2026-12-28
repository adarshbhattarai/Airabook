import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, Clapperboard, Loader2, Plus, Sparkles, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function PageActionBar({
  aiStyle,
  onAiStyleChange,
  aiBusy,
  onRewrite,
  isSaving,
  canCreateVideo,
  creatingVideoJob,
  onCreateVideo,
  onSave,
  onNewPage,
  onDelete,
}) {
  const [showAiStyleDropdown, setShowAiStyleDropdown] = useState(false);
  const [aiModel, setAiModel] = useState('gpt-6-luna');
  const [showModelDropdown, setShowModelDropdown] = useState(false);
  const modelDropdownRef = useRef(null);
  const aiStyleDropdownRef = useRef(null);
  const modelDropdownTriggerRef = useRef(null);
  const aiStyleDropdownTriggerRef = useRef(null);
  const [modelDropdownPlacement, setModelDropdownPlacement] = useState('top');
  const [aiStyleDropdownPlacement, setAiStyleDropdownPlacement] = useState('top');
  const hasAiInstruction = aiStyle.trim().length > 0;

  const resolveDropdownPlacement = useCallback((triggerEl, menuHeight = 220) => {
    const rect = triggerEl?.getBoundingClientRect();
    if (!rect) return 'top';
    const spaceAbove = rect.top;
    const spaceBelow = window.innerHeight - rect.bottom;
    if (spaceBelow >= menuHeight || spaceBelow >= spaceAbove) {
      return 'bottom';
    }
    return 'top';
  }, []);

  const getDropdownPositionClasses = useCallback(
    (placement) => placement === 'bottom'
      ? 'top-full mt-2 origin-top'
      : 'bottom-full mb-2 origin-bottom',
    []
  );

  const toggleModelDropdown = useCallback(() => {
    setShowModelDropdown((current) => {
      const next = !current;
      if (next) {
        setModelDropdownPlacement(resolveDropdownPlacement(modelDropdownTriggerRef.current, 140));
        setShowAiStyleDropdown(false);
      }
      return next;
    });
  }, [resolveDropdownPlacement]);

  const toggleAiStyleDropdown = useCallback(() => {
    setShowAiStyleDropdown((current) => {
      const next = !current;
      if (next) {
        setAiStyleDropdownPlacement(resolveDropdownPlacement(aiStyleDropdownTriggerRef.current, 220));
        setShowModelDropdown(false);
      }
      return next;
    });
  }, [resolveDropdownPlacement]);

  useEffect(() => {
    if (!showModelDropdown && !showAiStyleDropdown) return undefined;

    const handleClickAway = (event) => {
      const target = event.target;
      if (modelDropdownRef.current?.contains(target) || aiStyleDropdownRef.current?.contains(target)) {
        return;
      }
      setShowModelDropdown(false);
      setShowAiStyleDropdown(false);
    };

    const handleEscape = (event) => {
      if (event.key === 'Escape') {
        setShowModelDropdown(false);
        setShowAiStyleDropdown(false);
      }
    };

    document.addEventListener('mousedown', handleClickAway);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickAway);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [showModelDropdown, showAiStyleDropdown]);

  return (
    <div className="mt-4 pb-6 w-full relative z-20">
      <div className="editor-action-bar editor-action-bar-docked w-full rounded-card border border-border bg-popover px-4 py-2 shadow-sm">
        <div className="flex flex-wrap items-center gap-2 w-full">
          <div className="relative flex items-center gap-2 min-w-0 flex-1 flex-wrap">
            <Button
              variant="ghost"
              size="sm"
              className="h-8 px-2 text-destructive hover:bg-destructive/10 hover:text-destructive"
              aria-label="Delete page"
              title="Delete page"
              onClick={onDelete}
            >
              <Trash2 className="h-4 w-4" />
            </Button>
            <div ref={modelDropdownRef} className="relative flex items-center">
              <Button
                ref={modelDropdownTriggerRef}
                type="button"
                variant="outline"
                size="sm"
                onClick={toggleModelDropdown}
                className="h-8 px-2 text-xs"
              >
                {aiModel}
                <ChevronDown className="h-3 w-3 ml-1" />
              </Button>
              {showModelDropdown && (
                <div className={`absolute rounded-menu border border-border bg-popover p-1 text-popover-foreground shadow-md left-0 w-36 z-30 ${getDropdownPositionClasses(modelDropdownPlacement)}`}>
                  {['gpt-6-luna'].map(model => (
                    <button
                      key={model}
                      onClick={() => {
                        setAiModel(model);
                        setShowModelDropdown(false);
                      }}
                      className="w-full rounded-control px-2.5 py-1.5 text-left text-small hover:bg-accent"
                    >
                      {model}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <div ref={aiStyleDropdownRef} className="relative flex items-center gap-1">
              <Input
                value={aiStyle}
                onChange={(e) => onAiStyleChange(e.target.value)}
                placeholder="Prompt for rewrite or clip..."
                className="h-8 w-28 sm:w-40 md:w-56 text-xs"
              />
              <Button
                ref={aiStyleDropdownTriggerRef}
                type="button"
                variant="outline"
                size="sm"
                onClick={toggleAiStyleDropdown}
                className="h-8 px-2"
              >
                <ChevronDown className="h-4 w-4" />
              </Button>

              {showAiStyleDropdown && (
                <div className={`absolute rounded-menu border border-border bg-popover p-1 text-popover-foreground shadow-md left-0 w-48 z-30 ${getDropdownPositionClasses(aiStyleDropdownPlacement)}`}>
                  {['Improve clarity', 'Make it concise', 'Fix grammar', 'Expand this'].map(style => (
                    <button
                      key={style}
                      onClick={() => {
                        onAiStyleChange(style);
                        setShowAiStyleDropdown(false);
                      }}
                      className="w-full rounded-control px-2.5 py-1.5 text-left text-small hover:bg-accent"
                    >
                      {style}
                    </button>
                  ))}
                </div>
              )}
            </div>
            <Button
              variant="secondary"
              size="sm"
              className="h-8 whitespace-nowrap"
              onClick={() => onRewrite(aiStyle)}
              disabled={aiBusy || !hasAiInstruction}
            >
              <Sparkles className="h-4 w-4 mr-1" />
              Rewrite
            </Button>
            {canCreateVideo && (
              <Button
                variant="outline"
                size="sm"
                className="h-8 whitespace-nowrap"
                data-testid="book-detail-create-video"
                onClick={onCreateVideo}
                disabled={creatingVideoJob || isSaving}
              >
                {creatingVideoJob ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <Clapperboard className="h-4 w-4 mr-1" />}
                Generate Clip
              </Button>
            )}
          </div>
          <Button
            variant="appSuccess"
            size="sm"
            className="editor-save-btn h-8 whitespace-nowrap min-w-[110px] max-sm:h-11"
            onClick={onSave}
          >
            {isSaving ? 'Saving...' : 'Save'}
          </Button>
          {onNewPage && (
            <Button
              variant="outline"
              size="sm"
              className="h-8 whitespace-nowrap min-w-[110px]"
              onClick={onNewPage}
              disabled={isSaving || creatingVideoJob}
            >
              <Plus className="h-4 w-4 mr-1" />
              New Page
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
