import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  dialogCardClass,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Textarea } from '@/components/ui/textarea';
import {
  listVideoModels, MANIM_VIDEO_MODEL, suggestReferenceImages, VEO_VIDEO_MODEL,
} from '@/services/videoJobsService';
import { Ban, ChevronDown, Clapperboard, Loader2, Shapes, Sparkles, Video } from 'lucide-react';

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

const selectClasses = 'h-control w-full rounded-control border border-input bg-background px-2.5 text-control text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50';

const modelPresentation = {
  manim: { icon: Shapes, description: 'Diagrams, labels, and animated shapes' },
  veo: { icon: Sparkles, description: 'AI video from page content or an instruction' },
};

function ModelLabel({ model, description }) {
  const { icon: Icon = Video, description: defaultDescription } = modelPresentation[model.id] ?? {};
  return <>
    <span className="grid size-8 shrink-0 place-items-center rounded-control bg-secondary text-secondary-foreground">
      <Icon aria-hidden="true" className="size-4" />
    </span>
    <span className="min-w-0 text-left">
      <span className="block text-control font-medium">{model.label}</span>
      {(description || defaultDescription) && <span className="block text-tiny font-normal text-muted-foreground">{description || defaultDescription}</span>}
    </span>
  </>;
}

const NO_REFERENCE_IMAGE = 'none';

function useDebouncedValue(value, delay) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}

function ReferenceImagePicker({ query, selectedId, suggestedId, disabled, onSelect }) {
  const images = query.data?.images ?? [];
  return (
    <div className="space-y-2" data-testid="veo-reference-image-picker">
      <div className="flex items-baseline justify-between gap-2">
        <span id="veo-reference-image-label" className="text-control font-medium">Starting image</span>
        {query.isFetching && <span role="status" className="flex items-center gap-1 text-tiny text-muted-foreground">
          <Loader2 aria-hidden="true" className="size-3 animate-spin" />Choosing an image…
        </span>}
      </div>
      {query.isError && <p role="status" className="text-tiny text-muted-foreground">
        Couldn’t load the page images. The planner will choose one when the clip starts.
      </p>}
      {query.isSuccess && images.length === 0 && <p className="text-tiny text-muted-foreground">
        This page has no saved JPEG or PNG images, so the clip starts from the page text.
      </p>}
      {images.length > 0 && <>
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-4" role="group" aria-labelledby="veo-reference-image-label">
          {images.map((image, index) => {
            const label = image.caption || image.name || `Image ${index + 1}`;
            const selected = selectedId === image.id;
            return (
              <Button key={image.id} type="button" variant={selected ? 'secondary' : 'outline'} disabled={disabled}
                aria-pressed={selected} data-testid="veo-reference-image-option"
                aria-label={`${label}${image.id === suggestedId ? ' (suggested)' : ''}`}
                className={`relative h-auto flex-col items-stretch gap-1 border p-1 ${selected ? 'border-foreground' : ''}`}
                onClick={() => onSelect(image.id)}>
                <img src={image.url} alt="" loading="lazy" className="aspect-video w-full rounded object-cover" />
                <span className="truncate px-1 text-left text-xs font-normal">{label}</span>
                {image.id === suggestedId && <span className="absolute left-1.5 top-1.5 rounded bg-background/90 px-1 text-tiny font-medium">
                  Suggested
                </span>}
              </Button>
            );
          })}
          <Button type="button" variant={selectedId === NO_REFERENCE_IMAGE ? 'secondary' : 'outline'} disabled={disabled}
            aria-pressed={selectedId === NO_REFERENCE_IMAGE} data-testid="veo-reference-image-none"
            aria-label={`No starting image${suggestedId == null ? ' (suggested)' : ''}`}
            className={`h-auto flex-col gap-1 border p-1 text-tiny font-normal ${selectedId === NO_REFERENCE_IMAGE ? 'border-foreground' : ''}`} onClick={() => onSelect(NO_REFERENCE_IMAGE)}>
            <Ban aria-hidden="true" className="size-4" />No image
          </Button>
        </div>
        <p className="text-tiny text-muted-foreground">
          Veo starts the clip from this image. Images added since the last save appear after the page is saved.
        </p>
      </>}
    </div>
  );
}

export default function ManimVideoDialog({
  open,
  onOpenChange,
  defaultInstruction = '',
  loading = false,
  onConfirm,
  bookId,
  chapterId,
  pageId,
}) {
  const [instruction, setInstruction] = useState(defaultInstruction);
  const [quality, setQuality] = useState('low');
  const [modelId, setModelId] = useState('');
  const [preset, setPreset] = useState('');
  const [planningModel, setPlanningModel] = useState('');
  const [referenceChoice, setReferenceChoice] = useState(null);
  const catalog = useQuery({
    queryKey: ['video-models'],
    queryFn: ({ signal }) => listVideoModels({ signal }),
    enabled: open,
  });
  const models = catalog.data ?? (catalog.isError ? [MANIM_VIDEO_MODEL] : []);
  const videoModels = models.filter((model) => model.kind === 'video');
  const planningModels = models.filter((model) => model.kind === 'planning');
  const selectedModel = videoModels.find((model) => model.id === modelId) ?? videoModels[0];
  const showUnavailableVeo = !videoModels.some((model) => model.id === VEO_VIDEO_MODEL.id);
  const selectedPlanningModel = planningModels.find((model) => model.id === planningModel)?.id;
  const usesVeo = selectedModel?.id === VEO_VIDEO_MODEL.id;
  const debouncedInstruction = useDebouncedValue(instruction.trim(), 700);
  const referenceImages = useQuery({
    queryKey: ['video-reference-images', bookId, chapterId, pageId, selectedPlanningModel ?? '', debouncedInstruction],
    queryFn: ({ signal }) => suggestReferenceImages({
      bookId, chapterId, pageId, instruction: debouncedInstruction, planningModel: selectedPlanningModel, signal,
    }),
    enabled: open && usesVeo && Boolean(bookId && chapterId && pageId),
    placeholderData: (previous) => previous,
    staleTime: 5 * 60 * 1000,
    retry: false,
  });
  const pageImages = referenceImages.data?.images ?? [];
  const suggestedImageId = referenceImages.data?.suggestedImageId ?? null;
  const chosenImageId = referenceChoice === NO_REFERENCE_IMAGE || pageImages.some((image) => image.id === referenceChoice)
    ? referenceChoice
    : (suggestedImageId ?? NO_REFERENCE_IMAGE);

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
      setReferenceChoice(null);
    }
  }, [open, defaultInstruction]);

  const handleConfirm = () => {
    if (!selectedModel || loading) return;
    onConfirm?.({
      instruction: instruction.trim(),
      model: selectedModel.id,
      quality: selectedModel.supportsRenderQuality ? quality : undefined,
      preset: selectedModel.presets?.includes(preset) ? preset : undefined,
      planningModel: selectedPlanningModel,
      referenceImage: usesVeo && pageImages.length > 0 ? chosenImageId : undefined,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={`${dialogCardClass} max-w-lg`}
        data-testid="manim-video-dialog"
      >
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 max-sm:justify-center">
            <Clapperboard aria-hidden="true" className="h-4 w-4 text-muted-foreground" />
            Generate a page video
          </DialogTitle>
          <DialogDescription>
            Choose a video model and describe what the clip should show. A preset can fill in the instruction for you.
          </DialogDescription>
        </DialogHeader>

        <div className="mt-5 space-y-5">
          <div className="space-y-2">
            <span id="page-video-model-label" className="text-control font-medium">Video model</span>
            <DropdownMenu modal={false}>
              <DropdownMenuTrigger asChild>
                <Button type="button" variant="outline" aria-labelledby="page-video-model-label page-video-model-value"
                  disabled={loading || catalog.isPending}
                  className="h-auto min-h-12 w-full justify-between gap-3 px-3 py-2 text-foreground">
                  <span id="page-video-model-value" className="flex min-w-0 items-center gap-3">
                    {selectedModel ? <ModelLabel model={selectedModel} /> : catalog.isPending ? 'Checking video models…' : 'No video models available'}
                  </span>
                  <ChevronDown aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="z-[60] w-[var(--radix-dropdown-menu-trigger-width)]">
                <DropdownMenuRadioGroup value={selectedModel?.id ?? ''} onValueChange={(id) => {
                  setModelId(id);
                  if (!videoModels.find((model) => model.id === id)?.presets?.includes(preset)) setPreset('');
                }}>
                  {videoModels.map((model) => <DropdownMenuRadioItem key={model.id} value={model.id} className="gap-3 py-2">
                    <ModelLabel model={model} />
                  </DropdownMenuRadioItem>)}
                  {showUnavailableVeo && <DropdownMenuRadioItem value={VEO_VIDEO_MODEL.id} disabled className="gap-3 py-2">
                    <ModelLabel model={VEO_VIDEO_MODEL} description={catalog.isError ? 'Availability could not be checked' : 'Unavailable on this server'} />
                  </DropdownMenuRadioItem>}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
            {catalog.isError && <div className="flex items-center gap-2 text-tiny text-muted-foreground">
              <p role="status">Couldn’t refresh video models.</p>
              <Button type="button" variant="ghost" size="sm" disabled={catalog.isFetching} onClick={() => void catalog.refetch()}>Retry</Button>
            </div>}
          </div>
          {planningModels.length > 0 && (
            <div className="space-y-2">
              <label className="text-control font-medium" htmlFor="page-video-planning-model">Planning model</label>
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
                  <Button key={option.id} type="button" size="sm" variant={preset === option.id ? 'secondary' : 'outline'}
                    className={`border ${preset === option.id ? 'border-foreground' : ''}`}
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
            <label className="block text-control font-medium" htmlFor="manim-instruction">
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
              className="resize-none"
            />
          </div>

          {usesVeo && <ReferenceImagePicker query={referenceImages} selectedId={chosenImageId}
            suggestedId={suggestedImageId} disabled={loading} onSelect={setReferenceChoice} />}

          {selectedModel?.supportsRenderQuality && <div className="space-y-2">
            <p className="text-control font-medium">Render quality</p>
            <div className="grid grid-cols-3 gap-2" data-testid="manim-video-quality-selector">
              {QUALITY_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  data-testid={`manim-quality-${opt.value}`}
                  onClick={() => setQuality(opt.value)}
                  aria-pressed={quality === opt.value}
                  disabled={loading}
                  className={`manim-quality-option rounded-card border px-3 py-2 text-left transition-colors ${
                    quality === opt.value
                      ? 'manim-quality-option-selected border-foreground bg-accent text-foreground'
                      : 'border-input bg-background text-foreground hover:bg-accent'
                  }`}
                >
                  <p className="text-control font-medium">{opt.label}</p>
                  <p className="mt-0.5 text-tiny text-muted-foreground">{opt.description}</p>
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
