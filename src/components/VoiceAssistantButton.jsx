import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { Mic, MicOff, Loader2, Volume2, Brain, Lock, ChevronDown } from 'lucide-react';
import { useVoiceAssistant } from '@/hooks/useVoiceAssistant';
import { useVoiceSelection } from '@/hooks/useVoiceSelection';
import { useAuth } from '@/context/AuthContext';
import { getVoiceAssistantUpgradeMessage, hasVoiceAssistantAccess } from '@/lib/billing';
import { cn } from '@/lib/utils';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';

const LockedVoiceAssistantButton = ({ className = '', lockedReason }) => (
  <span className="inline-flex" title={lockedReason}>
    <Button
      type="button"
      variant="ghost"
      disabled
      className={cn('gap-1.5 px-2 text-small', className)}
      aria-label={lockedReason}
    >
      <Lock aria-hidden="true" className="h-3.5 w-3.5" />
      Talk
    </Button>
  </span>
);

const EnabledVoiceAssistantButton = ({ bookId, chapterId, pageId, className = '' }) => {
  const { toast } = useToast();
  const [debugOpen, setDebugOpen] = useState(false);
  const lastErrorToastRef = useRef('');
  const {
    voices,
    selectedVoiceId,
    setSelectedVoiceId,
    voiceConfig,
    isLoading: isVoiceOptionsLoading,
  } = useVoiceSelection();

  const {
    status,
    canStart,
    wsConnected,
    level,
    vadSpeaking,
    lastError,
    startListening,
    stopListening,
    interrupt,
    disconnect,
    partialTranscript,
  } = useVoiceAssistant({ bookId, chapterId, pageId, voice: voiceConfig });

  useEffect(() => {
    if (status !== 'error') return;
    const message = lastError?.message || 'Voice error.';
    if (lastErrorToastRef.current === message) return;
    lastErrorToastRef.current = message;
    toast({ title: 'Voice error', description: message, variant: 'destructive' });
    // Return to idle state after error.
    disconnect();
  }, [disconnect, lastError?.message, status, toast]);

  const onClick = useCallback(async (e) => {
    try {
      // Shift-click toggles debug panel in dev.
      if (import.meta.env.DEV && e?.shiftKey) {
        setDebugOpen(v => !v);
        return;
      }

      if (status === 'listening' || status === 'user_speaking' || status === 'thinking') {
        stopListening();
        return;
      }
      if (status === 'assistant_speaking') {
        interrupt();
        return;
      }
      if (status === 'connecting') return;
      await startListening();
    } catch (e) {
      toast({
        title: 'Voice unavailable',
        description: e?.message || lastError?.message || 'Could not start voice.',
        variant: 'destructive',
      });
    }
  }, [disconnect, interrupt, lastError?.message, startListening, status, stopListening, toast]);

  const isConnecting = status === 'connecting';
  const isListening = status === 'listening' || status === 'user_speaking';
  const isUserSpeaking = status === 'user_speaking';
  const isThinking = status === 'thinking';
  const isAssistantSpeaking = status === 'assistant_speaking';

  const { Icon, label } = useMemo(() => {
    if (isConnecting) return { Icon: Loader2, label: 'Connecting…' };
    if (isAssistantSpeaking) return { Icon: Volume2, label: 'Interrupt' };
    if (isThinking) return { Icon: Brain, label: 'Thinking…' };
    if (isListening) return { Icon: MicOff, label: isUserSpeaking ? 'Listening (speaking)…' : 'Listening…' };
    return { Icon: Mic, label: 'Talk' };
  }, [isAssistantSpeaking, isConnecting, isListening, isThinking, isUserSpeaking]);

  const meterPct = Math.round(Math.min(1, Math.max(0, level)) * 100);

  const disableVoiceSelector = isConnecting || isListening || isThinking || isAssistantSpeaking;

  return (
    <div className="relative">
      <div className="flex items-center">
        <Button
          type="button"
          variant="ghost"
          size={label === 'Talk' ? 'icon' : 'default'}
          onClick={onClick}
          disabled={!canStart || isConnecting}
          className={cn('gap-1.5 text-small', label !== 'Talk' && 'px-2', className)}
          title="Talk with Aira (voice)"
        >
          <Icon aria-hidden="true" className={`h-4 w-4 ${isConnecting ? 'animate-spin' : ''}`} />
          <span className={label === 'Talk' ? 'sr-only' : ''}>{label}</span>
          {(isListening || isThinking) && (
            <span className="ml-2 flex items-center gap-1">
              <span className="h-1.5 w-10 rounded bg-app-gray-100 overflow-hidden">
                <span
                  className={`block h-full rounded ${vadSpeaking ? 'bg-app-iris' : 'bg-app-gray-300'}`}
                  style={{ width: `${meterPct}%` }}
                />
              </span>
            </span>
          )}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              disabled={disableVoiceSelector || isVoiceOptionsLoading}
              className="w-5 px-0 text-muted-foreground"
              title="Choose talk voice"
              aria-label="Choose talk voice"
            >
              <ChevronDown className="h-3.5 w-3.5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            <DropdownMenuRadioGroup value={selectedVoiceId} onValueChange={setSelectedVoiceId}>
              {voices.map((voice) => (
                <DropdownMenuRadioItem key={voice.id} value={voice.id}>
                  {voice.name}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {import.meta.env.DEV && debugOpen && (
        <div className="absolute right-0 mt-2 w-64 rounded-lg border border-border bg-card p-2 text-[11px] shadow-lg z-50">
          <div className="flex items-center justify-between">
            <span className="font-semibold">Voice debug</span>
            <button
              type="button"
              className="text-app-gray-500 hover:text-app-gray-900"
              onClick={() => setDebugOpen(false)}
            >
              Close
            </button>
          </div>
          <div className="mt-2 space-y-1 text-app-gray-700">
            <div><span className="font-semibold">wsConnected</span>: {String(wsConnected)}</div>
            <div><span className="font-semibold">status</span>: {status}</div>
            <div><span className="font-semibold">vadSpeaking</span>: {String(vadSpeaking)}</div>
            <div><span className="font-semibold">level</span>: {meterPct}</div>
            <div className="truncate"><span className="font-semibold">partial</span>: {partialTranscript || '-'}</div>
          </div>
          <div className="mt-2 text-[10px] text-app-gray-500">
            Shift-click Talk toggles this panel.
          </div>
        </div>
      )}
    </div>
  );
};

const VoiceAssistantButton = ({ bookId, chapterId, pageId, className = '' }) => {
  const { billing } = useAuth();
  const canUseVoiceAssistant = hasVoiceAssistantAccess(billing);
  const lockedReason = getVoiceAssistantUpgradeMessage(billing);

  if (!canUseVoiceAssistant) {
    return <LockedVoiceAssistantButton className={className} lockedReason={lockedReason} />;
  }

  return (
    <EnabledVoiceAssistantButton
      bookId={bookId}
      chapterId={chapterId}
      pageId={pageId}
      className={className}
    />
  );
};

export default VoiceAssistantButton;

