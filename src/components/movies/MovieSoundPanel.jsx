import React, { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NativeSelect } from '@/components/ui/native-select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { HARDCODED_VOICES } from '@/hooks/useVoiceSelection';
import { audioChange } from '@/lib/movies';

const VOLUMES = [[0.25, 'Quiet'], [0.5, 'Normal'], [0.8, 'Loud']];

const Toggle = ({ id, label, hint, ...props }) => (
  <div className="flex items-center justify-between gap-3">
    <Label htmlFor={id} className="min-w-0">
      <span className="block text-control font-medium text-foreground">{label}</span>
      {hint && <span className="block text-small font-normal text-muted-foreground">{hint}</span>}
    </Label>
    <Switch id={id} data-testid={id} {...props} />
  </div>
);

/** Voice, captions and music of the whole video. Changing them makes no clip again. */
export default function MovieSoundPanel({ audio, musicAvailable, disabled, onSave }) {
  const [form, setForm] = useState(() => ({
    narration: audio?.narration || 'AI',
    voiceId: audio?.voiceId || '',
    captions: Boolean(audio?.captions),
    clipSound: Boolean(audio?.clipSound),
    musicPrompt: audio?.music?.prompt || '',
    musicVolume: audio?.music?.volume ?? 0.5,
  }));
  const set = (change) => setForm((current) => ({ ...current, ...change }));
  const change = audioChange(audio, form);
  const volumes = VOLUMES.some(([value]) => value === form.musicVolume) ? VOLUMES : [...VOLUMES, [form.musicVolume, 'As it is now']];

  return (
    <form aria-labelledby="movie-sound-title" data-testid="movie-sound" className="rounded-card border border-border bg-card p-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSave(change);
      }}>
      <h2 id="movie-sound-title" className="text-section text-foreground">Sound</h2>
      <p className="mt-1 text-small text-muted-foreground">For the whole video. Your clips stay as they are.</p>
      <div className="mt-4 space-y-4">
        <Toggle id="movie-sound-narration" label="AI narration" checked={form.narration === 'AI'} disabled={disabled}
          onCheckedChange={(on) => set({ narration: on ? 'AI' : 'NONE' })} />
        {form.narration === 'AI' && (
          <div>
            <Label htmlFor="movie-sound-voice" className="text-small font-medium text-muted-foreground">Voice</Label>
            <NativeSelect id="movie-sound-voice" className="mt-1.5 w-full" value={form.voiceId} disabled={disabled}
              onChange={(event) => set({ voiceId: event.target.value })} data-testid="movie-sound-voice">
              <option value="">Standard voice</option>
              {HARDCODED_VOICES.map((voice) => <option key={voice.id} value={voice.id}>{voice.name}</option>)}
              {audio?.voiceId && !HARDCODED_VOICES.some((voice) => voice.id === audio.voiceId) && (
                <option value={audio.voiceId}>The voice it has now</option>
              )}
            </NativeSelect>
            {'voiceId' in change && <p className="mt-1.5 text-small text-muted-foreground">Every line is recorded again in this voice.</p>}
          </div>
        )}
        <Toggle id="movie-sound-captions" label="Captions" checked={form.captions} disabled={disabled}
          onCheckedChange={(captions) => set({ captions })} />
        <Toggle id="movie-sound-clips" label="Sound in cinematic clips" hint="Only for clips that were made with sound"
          checked={form.clipSound} disabled={disabled} onCheckedChange={(clipSound) => set({ clipSound })} />
        {(musicAvailable || audio?.music) && (
          <div>
            <Label htmlFor="movie-sound-music" className="text-small font-medium text-muted-foreground">Music</Label>
            <Textarea id="movie-sound-music" value={form.musicPrompt} maxLength={500} disabled={disabled}
              onChange={(event) => set({ musicPrompt: event.target.value })} className="mt-1.5"
              placeholder="For example: calm piano with soft strings. Leave empty for no music" data-testid="movie-sound-music" />
            {form.musicPrompt.trim() && (
              <NativeSelect aria-label="Music volume" className="mt-2 w-full" value={form.musicVolume} disabled={disabled}
                onChange={(event) => set({ musicVolume: Number(event.target.value) })} data-testid="movie-sound-volume">
                {volumes.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </NativeSelect>
            )}
          </div>
        )}
      </div>
      {Object.keys(change).length > 0 && (
        <Button type="submit" variant="outline" size="sm" className="mt-4" disabled={disabled} data-testid="movie-sound-save">Save sound</Button>
      )}
    </form>
  );
}
