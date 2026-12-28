import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Maximize2, Minimize2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/context/ThemeContext';
import { cn } from '@/lib/utils';

// Matches the live widget, which sends the latest 8 finished exchanges to the model.
const MAX_PREVIEW_HISTORY = 8;
const DEFAULT_SDK_SCRIPT = 'https://airabook-chat-sdk-dev.web.app/chat-client.js';

function getFrameUrl(instanceId, theme) {
  const configured = import.meta.env.VITE_AIRABOOK_CHAT_SDK_FRAME_URL;
  const scriptUrl = import.meta.env.VITE_AIRABOOK_CHAT_SDK_URL || DEFAULT_SDK_SCRIPT;
  const url = configured
    ? new URL(configured, window.location.origin)
    : new URL('widget-frame.html', scriptUrl);
  url.searchParams.set('mode', 'preview');
  url.searchParams.set('instanceId', instanceId);
  url.searchParams.set('parentOrigin', window.location.origin);
  // The widget is light unless told otherwise.
  if (theme === 'dark' || theme === 'matrix') url.searchParams.set('theme', theme);
  return url;
}

/** The chatbot as a visitor sees it, with the settings being edited. */
export default function WebsiteAgentPreview({ configuration, onPreviewQuestion }) {
  const frame = useRef(null);
  const instanceId = useRef(globalThis.crypto?.randomUUID?.() || `preview-${Date.now()}`);
  const callback = useRef(onPreviewQuestion);
  // Earlier Preview exchanges, oldest first. Browser-only; cleared whenever the chat frame reloads.
  const history = useRef([]);
  const [frameReady, setFrameReady] = useState(false);
  const [frameError, setFrameError] = useState('');
  const { theme } = useTheme();
  // Start over and a new app theme each load a new chat frame, which begins a new conversation.
  const [restarts, setRestarts] = useState(0);
  const conversation = `${theme}-${restarts}`;
  const conversationRef = useRef(conversation);
  conversationRef.current = conversation;
  const [loadedConversation, setLoadedConversation] = useState('');
  const frameLoading = loadedConversation !== conversation;
  const [large, setLarge] = useState(false);
  const largeButton = useRef(null);
  const closeButton = useRef(null);
  callback.current = onPreviewQuestion;

  const publicConfig = useMemo(() => ({
    header: { title: configuration.style.title },
    agentName: configuration.style.title,
    welcomeMessage: configuration.style.welcomeMessage,
    invitationText: 'Chat with us',
    privacyUrl: '',
    theme: { primaryColor: configuration.style.primaryColor },
    limits: { maxMessages: 10, maxMessageLength: 4000 },
    beta: false,
  }), [configuration.style.title, configuration.style.welcomeMessage, configuration.style.primaryColor]);
  const publicConfigRef = useRef(publicConfig);
  publicConfigRef.current = publicConfig;

  const frameUrl = useMemo(() => {
    try {
      return getFrameUrl(instanceId.current, theme);
    } catch {
      return null;
    }
  }, [theme]);

  const sendToFrame = (type, payload = {}) => {
    if (!frame.current?.contentWindow || !frameUrl) return;
    frame.current.contentWindow.postMessage({
      namespace: 'airabook-widget', version: 1, instanceId: instanceId.current, type, payload,
    }, frameUrl.origin);
  };

  const sendInit = () => sendToFrame('init', { preview: true, config: publicConfigRef.current });

  useLayoutEffect(() => {
    const onMessage = async (event) => {
      if (event.source !== frame.current?.contentWindow || event.origin !== frameUrl?.origin) return;
      const message = event.data;
      if (!message || message.namespace !== 'airabook-widget' || message.version !== 1
        || message.instanceId !== instanceId.current) return;
      if (message.type === 'ready') {
        setFrameReady(true);
        sendInit();
      }
      if (message.type === 'preview-question') {
        const text = message.payload?.message;
        const messageId = message.payload?.messageId;
        if (typeof text !== 'string' || !text.trim()) {
          sendToFrame('preview-error', { messageId, message: 'Enter a question to try the preview.' });
          return;
        }
        const asked = conversationRef.current;
        try {
          const reply = await callback.current(text, history.current.slice(-MAX_PREVIEW_HISTORY));
          // An answer to a conversation that was started over is dropped.
          if (asked !== conversationRef.current) return;
          if (typeof reply?.text === 'string' && reply.text.trim()) {
            history.current = [...history.current, { question: text, answer: reply.text }].slice(-MAX_PREVIEW_HISTORY);
          }
          sendToFrame('preview-reply', { messageId, reply });
        } catch (error) {
          if (asked !== conversationRef.current) return;
          const body = error?.response?.error || error?.response?.data?.error;
          sendToFrame('preview-error', {
            messageId,
            message: body?.message || error?.message || 'Chatbot Preview is temporarily unavailable.',
          });
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [frameUrl]);

  useLayoutEffect(() => {
    if (frameReady) sendToFrame('config', { config: publicConfig });
  }, [frameReady, publicConfig]);

  // Escape closes the large view, and focus goes back to the button that opened it.
  useEffect(() => {
    if (!large) return undefined;
    const opener = largeButton.current;
    const onKey = (event) => { if (event.key === 'Escape') setLarge(false); };
    window.addEventListener('keydown', onKey);
    closeButton.current?.focus();
    return () => { window.removeEventListener('keydown', onKey); opener?.focus(); };
  }, [large]);

  const startOver = () => {
    history.current = [];
    setFrameReady(false);
    setFrameError('');
    setRestarts((current) => current + 1);
  };

  return (
    <section aria-labelledby="agent-preview-heading" className="min-w-0 border-t border-border bg-sidebar px-4 pb-6 pt-3 md:px-8 xl:border-l xl:border-t-0 xl:pb-4">
      {/* The large view must not sit inside a sticky box, or the page header would cover it. */}
      <div className={cn('flex flex-col items-center gap-3', !large && 'xl:sticky xl:top-28')}>
        <div className="flex w-full items-center gap-1">
          <h2 id="agent-preview-heading" className="text-section">Preview</h2>
          <p role="status" className="ml-2 min-w-0 flex-1 truncate text-small text-muted-foreground">{frameUrl && frameLoading ? 'Loading…' : ''}</p>
          <Button type="button" variant="ghost" size="sm" onClick={startOver} disabled={!frameUrl} data-testid="website-agent-preview-start-over">Start over</Button>
          <Button ref={largeButton} type="button" variant="ghost" size="icon" onClick={() => setLarge(true)} disabled={!frameUrl} aria-label="Open large preview" title="Open large preview" data-testid="website-agent-preview-large">
            <Maximize2 aria-hidden="true" className="h-4 w-4" />
          </Button>
        </div>

        {/* Only the classes change between the two sizes, so the conversation stays. */}
        <div
          role={large ? 'dialog' : undefined}
          aria-modal={large ? 'true' : undefined}
          aria-label={large ? 'Chatbot preview, large view' : undefined}
          data-testid="website-agent-preview-view"
          onClick={large ? (event) => { if (event.target === event.currentTarget) setLarge(false); } : undefined}
          className={large ? 'fixed inset-0 z-50 flex flex-col items-center justify-center gap-3 bg-black/70 p-4 backdrop-blur-sm sm:p-8' : 'w-full max-w-[400px]'}
        >
          {large && (
            <div className="flex w-full max-w-3xl justify-end">
              <Button ref={closeButton} type="button" variant="secondary" onClick={() => setLarge(false)} className="gap-1.5" data-testid="website-agent-preview-large-close">
                <Minimize2 aria-hidden="true" className="h-4 w-4" />Exit large view
              </Button>
            </div>
          )}
          <div className={cn(
            'relative w-full overflow-hidden rounded-[14px] border border-border bg-card shadow-appCard',
            large ? 'min-h-0 max-h-[52rem] max-w-3xl flex-1' : 'h-[480px] xl:h-[calc(100dvh-17rem)] xl:max-h-[600px] xl:min-h-[420px]',
          )}
          >
            {!frameUrl && (
              <div role="alert" className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center text-small text-muted-foreground">
                <AlertTriangle aria-hidden="true" className="h-5 w-5 text-destructive" />
                <p>Chatbot Preview could not load. Check the ChatSDK frame URL configuration.</p>
              </div>
            )}
            {frameUrl && frameError && (
              <div role="alert" className="absolute inset-x-3 top-3 z-10 flex items-center gap-2 rounded-control border border-destructive/30 bg-background p-3 text-control text-destructive">
                <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0" />{frameError}
              </div>
            )}
            {frameUrl && (
              <iframe
                key={conversation}
                ref={frame}
                title="Chatbot Preview"
                data-testid="website-agent-preview-frame"
                src={frameUrl.toString()}
                onLoad={() => { history.current = []; setFrameReady(false); setFrameError(''); setLoadedConversation(conversation); sendInit(); }}
                onError={() => { setLoadedConversation(conversation); setFrameError('The ChatSDK preview could not be reached.'); }}
                // Without its own scheme the browser paints a white page behind the widget in the dark themes.
                className="block h-full w-full border-0 [color-scheme:light]"
                sandbox="allow-scripts allow-same-origin"
              />
            )}
          </div>
        </div>
        <p className="text-center text-small text-muted-foreground">Uses the settings you’re editing, before you publish.</p>
      </div>
    </section>
  );
}
