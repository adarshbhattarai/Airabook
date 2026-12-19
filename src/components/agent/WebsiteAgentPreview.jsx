import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Loader2, Minimize2 } from 'lucide-react';

const DEFAULT_SDK_SCRIPT = 'https://airabook-chat-sdk-dev.web.app/chat-client.js';

function getFrameUrl(instanceId) {
  const configured = import.meta.env.VITE_AIRABOOK_CHAT_SDK_FRAME_URL;
  const scriptUrl = import.meta.env.VITE_AIRABOOK_CHAT_SDK_URL || DEFAULT_SDK_SCRIPT;
  const url = configured
    ? new URL(configured, window.location.origin)
    : new URL('widget-frame.html', scriptUrl);
  url.searchParams.set('mode', 'preview');
  url.searchParams.set('instanceId', instanceId);
  url.searchParams.set('parentOrigin', window.location.origin);
  return url;
}

export default function WebsiteAgentPreview({ configuration, onPreviewQuestion, expanded = false, onExpandedChange }) {
  const frame = useRef(null);
  const instanceId = useRef(globalThis.crypto?.randomUUID?.() || `preview-${Date.now()}`);
  const callback = useRef(onPreviewQuestion);
  const [frameReady, setFrameReady] = useState(false);
  const [frameError, setFrameError] = useState('');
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
      return getFrameUrl(instanceId.current);
    } catch {
      return null;
    }
  }, []);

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
        try {
          const reply = await callback.current(text);
          sendToFrame('preview-reply', { messageId, reply });
        } catch (error) {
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

  // Esc closes the large view; the page behind it stops scrolling while it is open.
  useEffect(() => {
    if (!expanded) return undefined;
    const onKey = (event) => { if (event.key === 'Escape') onExpandedChange?.(false); };
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => { document.body.style.overflow = overflow; window.removeEventListener('keydown', onKey); };
  }, [expanded, onExpandedChange]);

  if (!frameUrl) {
    return (
      <div role="alert" className="flex min-h-[24rem] flex-col items-center justify-center gap-3 p-6 text-center text-sm text-muted-foreground">
        <AlertTriangle aria-hidden="true" className="h-5 w-5 text-destructive" />
        <p>Chatbot Preview could not load. Check the ChatSDK frame URL configuration.</p>
      </div>
    );
  }

  return (
    <div
      role={expanded ? 'dialog' : undefined}
      aria-modal={expanded ? 'true' : undefined}
      aria-label={expanded ? 'Chatbot Preview, large view' : undefined}
      onClick={expanded ? (event) => { if (event.target === event.currentTarget) onExpandedChange?.(false); } : undefined}
      className={expanded
        ? 'fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm sm:p-8'
        : 'flex min-h-[30rem] flex-1 flex-col'}
    >
    <div className={expanded
      ? 'relative flex h-full max-h-[52rem] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-border bg-muted/30 shadow-2xl'
      : 'relative min-h-[30rem] flex-1 overflow-hidden rounded-2xl border border-border bg-muted/30'}>
      {expanded && (
        <button type="button" onClick={() => onExpandedChange?.(false)} aria-label="Exit large view" title="Exit large view (Esc)"
          className="absolute right-3 top-3 z-20 inline-flex h-9 w-9 items-center justify-center rounded-full bg-background/90 text-foreground shadow-md hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Minimize2 aria-hidden="true" className="h-4 w-4" />
        </button>
      )}
      {frameError && (
        <div role="alert" className="absolute inset-x-3 top-3 z-10 flex items-center gap-2 rounded-lg border border-destructive/30 bg-background/95 p-3 text-sm text-destructive shadow-sm">
          <AlertTriangle aria-hidden="true" className="h-4 w-4 shrink-0" />{frameError}
        </div>
      )}
      <iframe
        ref={frame}
        title="Chatbot Preview"
        data-testid="website-agent-preview-frame"
        src={frameUrl.toString()}
        onLoad={() => { setFrameReady(false); setFrameError(''); sendInit(); }}
        onError={() => setFrameError('The ChatSDK preview could not be reached.')}
        className={expanded ? 'h-full w-full flex-1 border-0' : 'h-[30rem] min-h-full w-full border-0'}
        sandbox="allow-scripts allow-same-origin"
      />
      {!frameError && (
        <div className="pointer-events-none absolute bottom-2 left-1/2 z-10 -translate-x-1/2 rounded-full bg-background/90 px-3 py-1 text-xs text-muted-foreground shadow-sm">
          <Loader2 aria-hidden="true" className="mr-1 inline h-3 w-3 animate-spin" />Live preview
        </div>
      )}
    </div>
    </div>
  );
}
