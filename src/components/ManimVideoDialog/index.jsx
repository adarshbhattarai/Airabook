import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { listVideoModels, MANIM_VIDEO_MODEL } from '@/services/videoJobsService';
import { Clapperboard, Loader2 } from 'lucide-react';

const QUALITY_OPTIONS = [
  { value: 'low', label: 'Low', description: 'Fast preview' },
  { value: 'medium', label: 'Medium', description: 'Balanced' },
  { value: 'high', label: 'High', description: 'Full quality' },
];

const PRESETS = [
  {
    id: 'summarize',
    label: 'Summarize as a video',
    instruction: 'Summarize the main ideas of this page in a short video. Use one clear visual per idea and keep on-screen text brief.',
  },
  {
    id: 'animated_shapes',
    label: 'Animate shapes',
    instruction: 'Explain the main idea of this page with simple shapes, labels, and motion. Move or transform the shapes to show how the ideas relate.',
  },
];

const selectClasses = 'h-10 w-full rounded-lg border border-input bg-background px-3 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';

export default function ManimVideoDialog({
  open,
  onOpenChange,
  defaultInstruction = '',
  loading = false,
  onConfirm,
}) {
  const [instruction, setInstruction] = useState(defaultInstruction);
  const [quality, setQuality] = useState('low');
  const [modelId, setModelId] = useState('');
  const [preset, setPreset] = useState('');
  const [planningModel, setPlanningModel] = useState('');
  const catalog = useQuery({
    queryKey: ['video-models'],
    queryFn: ({ signal }) => listVideoModels({ signal }),
    enabled: open,
  });
  const models = catalog.data ?? [MANIM_VIDEO_MODEL];
  const videoModels = models.filter((model) => model.kind === 'video');
  const planningModels = models.filter((model) => model.kind === 'planning');
  const selectedModel = videoModels.find((model) => model.id === modelId) ?? videoModels[0];

  const getPresetModel = (presetId) => {
    const compatible = videoModels.filter((model) => model.presets?.includes(presetId));
    if (presetId === 'animated_shapes') return compatible.find((model) => model.id === 'manim');
    return compatible.find((model) => model.id === modelId && model.id !== 'manim')
      ?? compatible.find((model) => model.id !== 'manim') ?? compatible[0];
  };

  // Sync instruction when dialog opens with new page context
  useEffect(() => {
    if (open) {
      setInstruction(defaultInstruction);
      setQuality('low');
      setModelId('');
      setPreset('');
      setPlanningModel('');
    }
  }, [open, defaultInstruction]);

  const handleConfirm = () => {
    if (!selectedModel || loading) return;
    onConfirm?.({
      instruction: instruction.trim(),
      model: selectedModel.id,
      quality: selectedModel.supportsRenderQuality ? quality : undefined,
      preset: selectedModel.presets?.includes(preset) ? preset : undefined,
      planningModel: planningModels.find((model) => model.id === planningModel)?.id,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto rounded-2xl border bg-background p-5 text-foreground shadow-lg sm:p-6"
        data-testid="manim-video-dialog"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl font-bold">
            <Clapperboard aria-hidden="true" className="h-5 w-5 text-app-iris" />
            Generate a page video
          </DialogTitle>
          <DialogDescription>
            Choose a video model and describe what the clip should show. A preset can fill in the instruction for you.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-6 space-y-5">
          <div className="space-y-2">
            <label className="text-sm font-medium" htmlFor="page-video-model">Video model</label>
            <select id="page-video-model" className={selectClasses} value={selectedModel?.id ?? ''}
              disabled={loading || !videoModels.length} onChange={(event) => {
                setModelId(event.target.value);
                if (!videoModels.find((model) => model.id === event.target.value)?.presets?.includes(preset)) setPreset('');
              }}>
              {!videoModels.length && <option value="">No video models available</option>}
              {videoModels.map((model) => <option key={model.id} value={model.id}>{model.label}</option>)}
            </select>
            {catalog.isError && <p className="text-xs text-muted-foreground">Couldn’t refresh video models.</p>}
          </div>
          {planningModels.length > 0 && (
            <div className="space-y-2">
              <label className="text-sm font-medium" htmlFor="page-video-planning-model">Planning model</label>
              <select id="page-video-planning-model" className={selectClasses} value={planningModel} disabled={loading}
                onChange={(event) => setPlanningModel(event.target.value)}>
                <option value="">Automatic</option>
                {planningModels.map((model) => <option key={model.id} value={model.id}>{model.label}</option>)}
              </select>
            </div>
          )}
          <div className="space-y-2">
            <div className="flex flex-wrap gap-2" role="group" aria-label="Clip presets">
              {PRESETS.map((option) => {
                const model = getPresetModel(option.id);
                return (
                  <Button key={option.id} type="button" size="sm" variant={preset === option.id ? 'appOutline' : 'outline'}
                    aria-pressed={preset === option.id} disabled={loading || !model} onClick={() => {
                      setPreset(option.id);
                      setModelId(model.id);
                      setInstruction(option.instruction);
                    }}>
                    {option.label}
                  </Button>
                );
              })}
            </div>
            <label className="block text-sm font-medium" htmlFor="manim-instruction">
              Instruction <span className="font-normal text-muted-foreground">(optional)</span>
            </label>
            <Textarea
              id="manim-instruction"
              data-testid="manim-video-instruction"
              placeholder="Leave blank to use the page content."
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              rows={3}
              disabled={loading}
              className="resize-none text-sm"
            />
          </div>

          {selectedModel?.supportsRenderQuality && <div className="space-y-2">
            <p className="text-sm font-medium">Render quality</p>
            <div className="grid grid-cols-3 gap-2" data-testid="manim-video-quality-selector">
              {QUALITY_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  data-testid={`manim-quality-${opt.value}`}
                  onClick={() => setQuality(opt.value)}
                  aria-pressed={quality === opt.value}
                  disabled={loading}
                  className={`manim-quality-option rounded-lg border px-3 py-2 text-left transition-colors ${
                    quality === opt.value
                      ? 'manim-quality-option-selected border-app-iris/40 bg-app-iris/10 text-app-iris'
                      : 'border-input bg-background text-foreground hover:bg-accent'
                  }`}
                >
                  <p className="text-sm font-medium">{opt.label}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{opt.description}</p>
                </button>
              ))}
            </div>
          </div>}
        </div>

        <DialogFooter className="mt-6 flex-row justify-end gap-2 space-x-0">
          <Button
            variant="outline"
            onClick={() => onOpenChange?.(false)}
            disabled={loading}
            data-testid="manim-video-cancel"
          >
            Cancel
          </Button>
          <Button
            onClick={handleConfirm}
            variant="appPrimary"
            disabled={loading || !selectedModel}
            data-testid="manim-video-confirm"
          >
            {loading
              ? <><Loader2 className="h-4 w-4 mr-2 animate-spin" />Creating…</>
              : <><Clapperboard className="h-4 w-4 mr-2" />Generate clip</>
            }
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
