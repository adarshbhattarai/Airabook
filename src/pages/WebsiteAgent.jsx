import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { knowledgeCollectionsOptions } from '@/services/enterpriseQueries';
import {
  getWebsiteAgent, previewWebsiteAgent, publishWebsiteAgent, websiteAgentKey,
} from '@/services/websiteAgentService';
import WebsiteAgentPreview from '@/components/agent/WebsiteAgentPreview';
import WebsiteAgentTests from '@/components/agent/tests/WebsiteAgentTests';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton, SkeletonLines, LoadingRegion } from '@/components/ui/skeleton';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { AlertTriangle, Check, ChevronDown, FileText, ListChecks, Loader2, MessageCircle, Palette, RefreshCw, Settings2 } from 'lucide-react';

const ACCESS_ROLES = new Set(['OWNER', 'ADMIN']);
const ACCENTS = [
  { name: 'Blue', value: '#224DAB' },
  { name: 'Violet', value: '#673BB0' },
  { name: 'Green', value: '#176348' },
];

const normalizeConfiguration = (value = {}) => ({
  instructions: typeof value.instructions === 'string' ? value.instructions : '',
  collectionIds: Array.isArray(value.collectionIds) ? value.collectionIds : [],
  tools: Array.isArray(value.tools) ? value.tools : [],
  skills: Array.isArray(value.skills) ? value.skills : [],
  style: {
    title: value.style?.title || 'Airabook',
    welcomeMessage: value.style?.welcomeMessage || 'Hi there. How can I help?',
    primaryColor: value.style?.primaryColor || '#224DAB',
  },
  fallback: {
    showContact: Boolean(value.fallback?.showContact),
    contactText: value.fallback?.contactText || '',
    phoneNumber: value.fallback?.phoneNumber || '',
  },
});

const requestConfiguration = (configuration) => ({
  ...configuration,
  instructions: configuration.instructions.trim(),
  collectionIds: [...configuration.collectionIds],
  fallback: {
    showContact: configuration.fallback.showContact,
    contactText: configuration.fallback.contactText.trim() || null,
    phoneNumber: configuration.fallback.phoneNumber.trim() || null,
  },
});

const errorBody = (error) => error?.response?.error || error?.response?.data?.error || {};

// Loading saved settings must never fall back to defaults: publishing defaults would overwrite the live chatbot.
export const describeLoadError = (error) => {
  const body = errorBody(error);
  const status = error?.status;
  const requestId = body.requestId || error?.response?.requestId || '';
  if (status === 404 && body.code === 'WEBSITE_AGENT_WORKSPACE_NOT_FOUND') {
    return { title: 'Chatbots aren’t available for this workspace', detail: body.message || 'Only Enterprise workspaces can publish a website chatbot.', retry: false, requestId };
  }
  if (status === 404 || status === 502 || status === 503 || status === 504 || !status) {
    return { title: 'Couldn’t load your chatbot settings', detail: 'The Airabook backend didn’t respond as expected. It may be updating; try again in a minute.', retry: true, requestId };
  }
  if (status === 401 || status === 403) {
    return { title: 'You don’t have access to these chatbot settings', detail: body.message || 'Ask a workspace owner or admin for access.', retry: false, requestId };
  }
  return { title: 'Couldn’t load your chatbot settings', detail: body.message || error?.message || 'Something went wrong.', retry: true, requestId };
};

function WebsiteAgentEditor({ account }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const queryKey = websiteAgentKey(user?.uid, account.id);
  const agentQuery = useQuery({
    queryKey,
    queryFn: ({ signal }) => getWebsiteAgent({ accountId: account.id, signal }),
    staleTime: Infinity,
  });
  const collectionsQuery = useQuery(knowledgeCollectionsOptions(user?.uid, account.id));
  const [configuration, setConfiguration] = useState(() => normalizeConfiguration());
  const configurationRef = useRef(configuration);
  const [publicationId, setPublicationId] = useState(null);
  const [publishedAt, setPublishedAt] = useState(null);
  const [activeTab, setActiveTab] = useState('configure');
  const [publishError, setPublishError] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [conflict, setConflict] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [announcement, setAnnouncement] = useState('');
  const [reloadBusy, setReloadBusy] = useState(false);
  const pendingAttempt = useRef(null);
  const fieldRefs = useRef({});
  const initialized = useRef(false);
  configurationRef.current = configuration;

  useEffect(() => {
    if (!agentQuery.data || initialized.current) return;
    initialized.current = true;
    setConfiguration(normalizeConfiguration(agentQuery.data.configuration));
    setPublicationId(agentQuery.data.published?.publicationId || null);
    setPublishedAt(agentQuery.data.published?.publishedAt || null);
  }, [agentQuery.data]);

  const collections = collectionsQuery.data || [];
  const updateConfiguration = useCallback((update) => {
    setConfiguration((current) => typeof update === 'function' ? update(current) : { ...current, ...update });
    setFieldErrors({});
    setPublishError('');
    setConflict(false);
  }, []);

  const updateStyle = (field, value) => updateConfiguration((current) => ({
    ...current, style: { ...current.style, [field]: value },
  }));
  const updateFallback = (field, value) => updateConfiguration((current) => ({
    ...current, fallback: { ...current.fallback, [field]: value },
  }));

  const previewQuestion = useCallback(async (message, history) => {
    return previewWebsiteAgent({
      accountId: account.id,
      configuration: requestConfiguration(configuration),
      message,
      history,
    });
  }, [account.id, configuration]);

  const setFieldFailure = (fields) => {
    const next = {};
    for (const item of fields) {
      const path = String(item.path || '').replace(/^configuration\./, '');
      const field = path.split('.').at(-1);
      if (['instructions', 'collectionIds', 'showContact', 'contactText', 'phoneNumber', 'title', 'welcomeMessage', 'primaryColor'].includes(field)) {
        next[field] = item.message || 'Check this setting.';
      }
    }
    if (Object.keys(next).length) {
      setFieldErrors(next);
      const target = next.phoneNumber || next.contactText || next.showContact
        ? 'configure' : next.title || next.welcomeMessage || next.primaryColor ? 'style' : 'configure';
      setActiveTab(target);
      window.requestAnimationFrame(() => {
        const field = next.phoneNumber ? 'phoneNumber' : next.contactText ? 'contactText'
          : next.title ? 'title' : next.welcomeMessage ? 'welcomeMessage' : next.primaryColor ? 'primaryColor' : null;
        if (field) fieldRefs.current[field]?.focus();
      });
    }
  };

  const publish = async () => {
    if (publishing) return;
    setPublishing(true);
    setPublishError('');
    setConflict(false);
    setFieldErrors({});
    const draftSnapshot = JSON.stringify(configuration);
    const attempt = pendingAttempt.current || {
      idempotencyKey: globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`,
      request: { expectedPublicationId: publicationId, configuration: requestConfiguration(configuration) },
      draftSnapshot,
    };
    pendingAttempt.current = attempt;
    try {
      const result = await publishWebsiteAgent({
        accountId: account.id,
        request: attempt.request,
        idempotencyKey: attempt.idempotencyKey,
      });
      pendingAttempt.current = null;
      const currentIsAttempt = JSON.stringify(configurationRef.current) === attempt.draftSnapshot;
      setPublicationId(result.published?.publicationId || null);
      setPublishedAt(result.published?.publishedAt || null);
      if (currentIsAttempt) setConfiguration(normalizeConfiguration(result.configuration));
      queryClient.setQueryData(queryKey, result);
      setAnnouncement('Your website agent has been published. New chats will use these settings.');
      setConflict(false);
    } catch (error) {
      const body = errorBody(error);
      if (error.status === 409 && body.code === 'AGENT_PUBLICATION_CONFLICT') {
        pendingAttempt.current = null;
        setConflict(true);
        setPublishError(body.message || 'Another version was published. Reload the current settings before publishing again.');
      } else if (Array.isArray(body.fields) && body.fields.length) {
        pendingAttempt.current = null;
        setFieldFailure(body.fields);
        setPublishError(body.message || 'Check the highlighted settings.');
      } else {
        if (error.status && error.status < 500) pendingAttempt.current = null;
        setPublishError(body.message || error.message || 'Unable to publish the website agent.');
      }
    } finally {
      setPublishing(false);
    }
  };

  const reloadLatest = async () => {
    setReloadBusy(true);
    setPublishError('');
    try {
      const result = await getWebsiteAgent({ accountId: account.id });
      initialized.current = true;
      setConfiguration(normalizeConfiguration(result.configuration));
      setPublicationId(result.published?.publicationId || null);
      setPublishedAt(result.published?.publishedAt || null);
      pendingAttempt.current = null;
      queryClient.setQueryData(queryKey, result);
      setConflict(false);
      setAnnouncement('Loaded the latest published settings.');
    } catch (error) {
      setPublishError(error?.message || 'Unable to reload the latest settings.');
    } finally {
      setReloadBusy(false);
    }
  };

  const toggleCollection = (id, checked) => updateConfiguration((current) => ({
    ...current,
    collectionIds: checked
      ? [...new Set([...current.collectionIds, id])]
      : current.collectionIds.filter((selected) => selected !== id),
  }));

  if (agentQuery.isPending) {
    return <ChatbotPageSkeleton label="Loading your chatbot settings…" />;
  }
  if (agentQuery.isError) {
    const problem = describeLoadError(agentQuery.error);
    return (
      <div className="flex min-h-[28rem] items-center justify-center p-6">
        <div role="alert" data-testid="website-agent-load-error" className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-appSoft">
          <div className="flex items-start gap-3">
            <AlertTriangle aria-hidden="true" className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-foreground">{problem.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{problem.detail}</p>
              {(agentQuery.error?.status || problem.requestId) && <p className="mt-3 font-mono text-xs text-muted-foreground">
                {agentQuery.error?.status ? `HTTP ${agentQuery.error.status}` : ''}{problem.requestId ? ` · request ${problem.requestId}` : ''}
              </p>}
            </div>
          </div>
          {problem.retry && <Button variant="outline" className="mt-5 gap-2" disabled={agentQuery.isFetching} onClick={() => void agentQuery.refetch()}>
            <RefreshCw aria-hidden="true" className={`h-4 w-4 ${agentQuery.isFetching ? 'animate-spin' : ''}`} />Retry
          </Button>}
        </div>
      </div>
    );
  }

  const accent = ACCENTS.find((item) => item.value === configuration.style.primaryColor) || ACCENTS[0];

  return (
    <div className="flex min-h-full flex-col px-4 py-5 sm:px-6 lg:px-8">
      <header className="mb-5 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <p className="text-sm font-medium text-muted-foreground">Website chatbot · {account.name}</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-foreground sm:text-3xl">Chatbots</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">Answers come only from the Knowledge Base collections you choose, and each answer cites the file and page it used.</p>
        </div>
        {publishedAt && <p className="text-xs text-muted-foreground">Last published {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(publishedAt))}</p>}
      </header>

      <div className="grid min-h-0 flex-1 gap-5 xl:grid-cols-[minmax(20rem,0.9fr)_minmax(24rem,1.1fr)]">
        <Card as="section" aria-label="Chatbot settings" className="flex min-h-[34rem] flex-col overflow-hidden">
          <div role="tablist" aria-label="Chatbot settings sections" className="flex border-b border-border px-3 pt-3 sm:px-5">
            <button type="button" role="tab" id="agent-configure-tab" aria-controls="agent-configure-panel" aria-selected={activeTab === 'configure'} onClick={() => setActiveTab('configure')}
              className={`inline-flex min-h-11 items-center gap-2 border-b-2 px-3 text-sm font-medium ${activeTab === 'configure' ? 'border-app-iris text-app-iris' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
              <Settings2 aria-hidden="true" className="h-4 w-4" />Configure
            </button>
            <button type="button" role="tab" id="agent-style-tab" aria-controls="agent-style-panel" aria-selected={activeTab === 'style'} onClick={() => setActiveTab('style')}
              className={`inline-flex min-h-11 items-center gap-2 border-b-2 px-3 text-sm font-medium ${activeTab === 'style' ? 'border-app-iris text-app-iris' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
              <Palette aria-hidden="true" className="h-4 w-4" />Style
            </button>
            <button type="button" role="tab" id="agent-test-tab" aria-controls="agent-test-panel" aria-selected={activeTab === 'test'} onClick={() => setActiveTab('test')}
              className={`inline-flex min-h-11 items-center gap-2 border-b-2 px-3 text-sm font-medium ${activeTab === 'test' ? 'border-app-iris text-app-iris' : 'border-transparent text-muted-foreground hover:text-foreground'}`}>
              <ListChecks aria-hidden="true" className="h-4 w-4" />Test
            </button>
          </div>

          <div id="agent-configure-panel" role="tabpanel" aria-labelledby="agent-configure-tab" hidden={activeTab !== 'configure'} className={`${activeTab === 'configure' ? 'block' : 'hidden'} flex-1 space-y-5 overflow-y-auto p-4 sm:p-5`}>
            <div className="space-y-2">
              <Label htmlFor="agent-instructions">Instructions</Label>
              <Textarea id="agent-instructions" aria-label="Chatbot instructions" maxLength={12000} rows={5} value={configuration.instructions}
                onChange={(event) => updateConfiguration({ instructions: event.target.value })} placeholder="Describe how your chatbot should help website visitors…" />
              <p className="text-xs text-muted-foreground">Set the tone and guidance for visitor questions.</p>
              {fieldErrors.instructions && <p role="alert" className="text-xs text-destructive">{fieldErrors.instructions}</p>}
            </div>

            <fieldset className="space-y-2">
              <legend className="text-sm font-medium">Knowledge Base collections</legend>
              <p className="text-xs text-muted-foreground">Visitors can only get answers from approved content in these collections.</p>
              <p className="flex items-start gap-1.5 text-xs text-muted-foreground"><FileText aria-hidden="true" className="mt-0.5 h-3.5 w-3.5 shrink-0" />Files must be Ready and have Chatbot switched on in Knowledge Base before they can be cited as sources. Publish again after changing it.</p>
              {collectionsQuery.isPending ? <SkeletonLines label="Loading collections…" className="rounded-xl border border-border p-2" />
                : collectionsQuery.isError ? <div role="alert" className="rounded-lg border border-destructive/30 p-3 text-sm text-destructive">Unable to load collections. <button type="button" className="underline" onClick={() => void collectionsQuery.refetch()}>Retry</button></div>
                  : collections.length === 0 ? <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">No collections yet. Create one in Knowledge Base first.</p>
                    : <div className="max-h-52 space-y-1 overflow-y-auto rounded-xl border border-border p-2">{collections.map((collection) => {
                      const checked = configuration.collectionIds.includes(collection.id);
                      return <label key={collection.id} className="flex cursor-pointer items-start gap-3 rounded-lg px-2 py-2.5 hover:bg-muted/60">
                        <input type="checkbox" aria-label={`Select ${collection.name}`} checked={checked} onChange={(event) => toggleCollection(collection.id, event.target.checked)} className="mt-1 h-4 w-4 accent-app-iris" />
                        <span className="min-w-0"><span className="block text-sm font-medium text-foreground">{collection.name}</span>{collection.description && <span className="mt-0.5 block text-xs text-muted-foreground">{collection.description}</span>}</span>
                      </label>;
                    })}</div>}
              {fieldErrors.collectionIds && <p role="alert" className="text-xs text-destructive">{fieldErrors.collectionIds}</p>}
            </fieldset>

            <div className="space-y-4 rounded-xl border border-border p-4">
              <div className="flex items-start justify-between gap-4">
                <div><Label htmlFor="agent-show-contact">Show contact when the chatbot can’t answer</Label><p className="mt-1 text-xs text-muted-foreground">Offer your public contact details when approved sources do not support an answer.</p></div>
                <Switch id="agent-show-contact" aria-label="Show contact when the chatbot can’t answer" checked={configuration.fallback.showContact} onCheckedChange={(checked) => updateFallback('showContact', checked)} />
              </div>
              {configuration.fallback.showContact && <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-2"><Label htmlFor="agent-contact-text">Public contact details</Label><Input id="agent-contact-text" aria-label="Public contact details" maxLength={180} value={configuration.fallback.contactText} onChange={(event) => updateFallback('contactText', event.target.value)} placeholder="travel@example.com" />{fieldErrors.contactText && <p role="alert" className="text-xs text-destructive">{fieldErrors.contactText}</p>}</div>
                <div className="space-y-2"><Label htmlFor="agent-phone">Public phone number</Label><Input id="agent-phone" ref={(node) => { fieldRefs.current.phoneNumber = node; }} aria-label="Public phone number" autoComplete="tel" maxLength={32} type="tel" value={configuration.fallback.phoneNumber} onChange={(event) => updateFallback('phoneNumber', event.target.value)} placeholder="+1 (202) 555-0148" />{fieldErrors.phoneNumber && <p role="alert" className="text-xs text-destructive">{fieldErrors.phoneNumber}</p>}</div>
              </div>}
              {fieldErrors.showContact && <p role="alert" className="text-xs text-destructive">{fieldErrors.showContact}</p>}
            </div>
          </div>

          <div id="agent-style-panel" role="tabpanel" aria-labelledby="agent-style-tab" hidden={activeTab !== 'style'} className={`${activeTab === 'style' ? 'block' : 'hidden'} flex-1 space-y-5 overflow-y-auto p-4 sm:p-5`}>
            <div className="rounded-xl border border-border bg-muted/30 p-4"><h2 className="text-sm font-semibold">Chatbot appearance</h2><p className="mt-1 text-xs text-muted-foreground">Changes appear in the preview right away and apply to new website chats after publishing.</p></div>
            <div className="space-y-2"><Label htmlFor="agent-title">Chatbot title</Label><Input id="agent-title" ref={(node) => { fieldRefs.current.title = node; }} aria-label="Chatbot title" maxLength={64} value={configuration.style.title} onChange={(event) => updateStyle('title', event.target.value)} />{fieldErrors.title && <p role="alert" className="text-xs text-destructive">{fieldErrors.title}</p>}</div>
            <div className="space-y-2"><Label htmlFor="agent-welcome">Welcome message</Label><Textarea id="agent-welcome" ref={(node) => { fieldRefs.current.welcomeMessage = node; }} aria-label="Welcome message" maxLength={180} rows={3} value={configuration.style.welcomeMessage} onChange={(event) => updateStyle('welcomeMessage', event.target.value)} />{fieldErrors.welcomeMessage && <p role="alert" className="text-xs text-destructive">{fieldErrors.welcomeMessage}</p>}</div>
            <div className="space-y-2"><Label id="agent-accent-label">Accent color</Label>
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button type="button" variant="outline" aria-label="Accent color" aria-labelledby="agent-accent-label" aria-invalid={Boolean(fieldErrors.primaryColor)} ref={(node) => { fieldRefs.current.primaryColor = node; }} className="w-full justify-between">
                  <span className="inline-flex items-center gap-3"><span aria-hidden="true" className="h-4 w-4 rounded-full border border-black/10" style={{ backgroundColor: accent.value }} />{accent.name}</span><ChevronDown aria-hidden="true" className="h-4 w-4" />
                </Button></DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="w-[var(--radix-dropdown-menu-trigger-width)]">
                  <DropdownMenuRadioGroup value={configuration.style.primaryColor} onValueChange={(value) => updateStyle('primaryColor', value)}>
                    {ACCENTS.map((item) => <DropdownMenuRadioItem key={item.value} value={item.value} aria-label={`${item.name} accent`} className="pr-3">
                      <span className="ml-1 inline-flex flex-1 items-center gap-3"><span aria-hidden="true" className="h-4 w-4 rounded-full border border-black/10" style={{ backgroundColor: item.value }} />{item.name}</span>
                      {configuration.style.primaryColor === item.value && <Check aria-hidden="true" className="ml-3 h-4 w-4 text-app-iris" />}
                    </DropdownMenuRadioItem>)}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
              {fieldErrors.primaryColor && <p role="alert" className="text-xs text-destructive">{fieldErrors.primaryColor}</p>}
            </div>
          </div>

          <div id="agent-test-panel" role="tabpanel" aria-labelledby="agent-test-tab" hidden={activeTab !== 'test'} className={`${activeTab === 'test' ? 'block' : 'hidden'} flex-1 overflow-y-auto p-4 sm:p-5`}>
            <WebsiteAgentTests uid={user?.uid} accountId={account.id} active={activeTab === 'test'} getConfiguration={() => requestConfiguration(configuration)} />
          </div>

          {(publishError || conflict) && <div role="alert" className="mx-4 mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive sm:mx-5">
            <span>{publishError}</span>{conflict && <Button type="button" variant="outline" size="sm" disabled={reloadBusy} onClick={() => void reloadLatest()}>{reloadBusy ? 'Loading…' : 'Reload latest settings'}</Button>}
          </div>}
        </Card>

        <Card as="section" aria-labelledby="agent-preview-heading" className="flex min-h-[34rem] flex-col overflow-hidden p-4 sm:p-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="min-w-0"><div className="flex items-center gap-2"><MessageCircle aria-hidden="true" className="h-4 w-4 text-app-iris" /><h2 id="agent-preview-heading" className="text-base font-semibold">Chatbot Preview</h2></div><p className="mt-1 text-xs text-muted-foreground">Try a visitor question with the settings you’re editing. Sources appear under each answer.</p></div>
            <span className="shrink-0 rounded-full bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:text-emerald-300">Preview</span>
          </div>
          <WebsiteAgentPreview configuration={configuration} onPreviewQuestion={previewQuestion} />
        </Card>
      </div>

      <footer className="sticky bottom-0 z-20 -mx-4 mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-border bg-background/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="min-w-0"><p role="status" className="text-sm text-muted-foreground">{announcement || (publicationId ? 'Publish to make these changes available to new website chats.' : 'Your website chatbot has not been published yet.')}</p></div>
        <Button type="button" onClick={() => void publish()} disabled={publishing || agentQuery.isPending} className="min-w-36 gap-2">
          {publishing && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />}{publishing ? 'Publishing…' : pendingAttempt.current ? 'Retry Publish' : 'Publish'}
        </Button>
      </footer>
    </div>
  );
}

// Mirrors the Chatbots layout: header, settings card on the left, preview on the right.
const ChatbotPageSkeleton = ({ label }) => (
  <LoadingRegion label={label} className="flex min-h-full flex-col px-4 py-5 sm:px-6 lg:px-8">
    <div className="mb-5"><Skeleton className="h-4 w-48" /><Skeleton className="mt-3 h-8 w-40" /><Skeleton className="mt-3 h-4 w-[28rem] max-w-full" /></div>
    <div className="grid flex-1 gap-5 xl:grid-cols-[minmax(20rem,0.9fr)_minmax(24rem,1.1fr)]">
      <Card className="min-h-[34rem] p-5">
        <div className="mb-6 flex gap-4 border-b border-border pb-3"><Skeleton className="h-6 w-24" /><Skeleton className="h-6 w-16" /></div>
        <Skeleton className="h-4 w-24" /><Skeleton className="mt-3 h-28 w-full rounded-xl" />
        <Skeleton className="mt-6 h-4 w-48" /><Skeleton className="mt-3 h-3.5 w-full" />
        <div className="mt-4 space-y-2 rounded-xl border border-border p-3">{[0, 1, 2].map((item) => <Skeleton key={item} className="h-5 w-2/3" />)}</div>
      </Card>
      <Card className="min-h-[34rem] p-5"><Skeleton className="h-5 w-32" /><Skeleton className="mt-4 h-[28rem] w-full rounded-2xl" /></Card>
    </div>
  </LoadingRegion>
);

export default function WebsiteAgent() {
  const workspace = useWorkspace();
  if (workspace?.loading) return <ChatbotPageSkeleton label="Loading workspace access…" />;
  if (workspace?.error) return <div role="alert" className="m-6 rounded-xl border border-destructive/30 bg-destructive/5 p-4 text-sm text-destructive">{workspace.error}</div>;
  if (workspace?.mode !== 'enterprise' || !workspace.account) return <div role="alert" className="m-6 rounded-xl border border-border bg-card p-5 text-sm">Select an Enterprise workspace to open Chatbots.</div>;
  if (!ACCESS_ROLES.has(workspace.account.role)) return <div className="m-6 max-w-xl rounded-2xl border border-border bg-card p-6 shadow-appSoft"><h1 className="text-xl font-semibold">Chatbots</h1><p role="alert" className="mt-2 text-sm text-muted-foreground">Only workspace owners and admins can configure the website chatbot.</p></div>;
  return <WebsiteAgentEditor key={workspace.account.id} account={workspace.account} />;
}
