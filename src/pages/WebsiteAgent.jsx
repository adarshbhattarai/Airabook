import { Loader2 } from 'lucide-react';
import ChatbotConfigureTab from '@/components/chatbots/ChatbotConfigureTab';
import ChatbotLoadError from '@/components/chatbots/ChatbotLoadError';
import ChatbotPageSkeleton from '@/components/chatbots/ChatbotPageSkeleton';
import ChatbotStyleTab from '@/components/chatbots/ChatbotStyleTab';
import WebsiteAgentPreview from '@/components/chatbots/WebsiteAgentPreview';
import WebsiteAgentTests from '@/components/chatbots/tests/WebsiteAgentTests';
import { requestConfiguration } from '@/components/chatbots/chatbotConfiguration';
import useChatbotEditor from '@/components/chatbots/useChatbotEditor';
import { PageContent } from '@/components/app/PageTitle';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';

const TABS = [{ value: 'configure', label: 'Configure' }, { value: 'style', label: 'Style' }, { value: 'test', label: 'Test' }];
const ACCESS_ROLES = new Set(['OWNER', 'ADMIN']);

function WebsiteAgentEditor({ account }) {
  const { user } = useAuth();
  const editor = useChatbotEditor({ uid: user?.uid, account });
  const {
    agentQuery, configuration, activeTab, setActiveTab, publicationId, publishedAt, announcement,
    publish, publishing, publishError, retrying, conflict, reloadLatest, reloadBusy, previewQuestion,
  } = editor;

  if (agentQuery.isPending) return <ChatbotPageSkeleton label="Loading your chatbot settings…" />;
  if (agentQuery.isError) return <ChatbotLoadError query={agentQuery} />;

  const lastPublished = publishedAt && new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(publishedAt));

  return (
    <div className="flex min-h-full flex-col">
      <header className="sticky top-0 z-20 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-border bg-background px-4 py-3 md:py-4 md:px-8">
        <div className="min-w-0 max-w-2xl flex-1 basis-72">
          <h1 className="text-title text-foreground">Chatbots</h1>
          <p className="mt-0.5 text-control text-muted-foreground">Website chatbot · {account.name}</p>
        </div>
        <div className="flex w-full items-center justify-between gap-4 sm:w-auto">
          <div className="min-w-0 max-w-xs text-small text-muted-foreground sm:text-right">
            {publishedAt && <p>Last published {lastPublished}</p>}
            <p role="status">{announcement || (publicationId ? 'Publish to make these changes available to new website chats.' : 'Your website chatbot has not been published yet.')}</p>
          </div>
          <Button type="button" onClick={() => void publish()} disabled={publishing || agentQuery.isPending} className="gap-1.5">
            {publishing && <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />}{publishing ? 'Publishing…' : retrying ? 'Retry Publish' : 'Publish'}
          </Button>
        </div>
      </header>

      {(publishError || conflict) && <div role="alert" className="mx-4 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-card border border-destructive/30 px-3 py-2.5 text-control text-destructive md:mx-8">
        <span>{publishError}</span>{conflict && <Button type="button" variant="outline" size="sm" disabled={reloadBusy} onClick={() => void reloadLatest()}>{reloadBusy ? 'Loading…' : 'Reload latest settings'}</Button>}
      </div>}

      <div className="grid min-h-0 flex-1 xl:grid-cols-2">
        <section aria-label="Chatbot settings" className="min-w-0 px-4 py-5 md:px-8">
          <p className="mb-4 max-w-2xl text-control text-muted-foreground">Answers come only from the Knowledge Base collections you choose, and each answer cites the file and page it used.</p>
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList aria-label="Chatbot settings sections">
              {TABS.map(({ value, label }) => (
                <TabsTrigger key={value} value={value} id={`agent-${value}-tab`} aria-controls={`agent-${value}-panel`}>{label}</TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="configure" id="agent-configure-panel" aria-labelledby="agent-configure-tab" className="space-y-[26px] pt-6">
              <ChatbotConfigureTab editor={editor} />
            </TabsContent>
            <TabsContent value="style" id="agent-style-panel" aria-labelledby="agent-style-tab" className="space-y-[26px] pt-6">
              <ChatbotStyleTab editor={editor} />
            </TabsContent>
            <TabsContent value="test" id="agent-test-panel" aria-labelledby="agent-test-tab" className="pt-6">
              <WebsiteAgentTests uid={user?.uid} accountId={account.id} active={activeTab === 'test'} getConfiguration={() => requestConfiguration(configuration)} />
            </TabsContent>
          </Tabs>
        </section>

        <section aria-labelledby="agent-preview-heading" className="flex min-h-[34rem] min-w-0 flex-col border-t border-border bg-sidebar px-4 py-5 md:px-8 xl:border-l xl:border-t-0">
          <div className="mb-4 flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 id="agent-preview-heading" className="text-section">Chatbot Preview</h2>
              <p className="mt-0.5 text-small text-muted-foreground">Try a visitor question with the settings you’re editing. Sources appear under each answer.</p>
            </div>
            <Badge variant="success">Preview</Badge>
          </div>
          <WebsiteAgentPreview configuration={configuration} onPreviewQuestion={previewQuestion} />
        </section>
      </div>
    </div>
  );
}

export default function WebsiteAgent() {
  const workspace = useWorkspace();
  if (workspace?.loading) return <ChatbotPageSkeleton label="Loading workspace access…" />;
  if (workspace?.error) return <PageContent role="alert" className="text-control text-destructive">{workspace.error}</PageContent>;
  if (workspace?.mode !== 'enterprise' || !workspace.account) return <PageContent role="alert" className="text-control">Select an Enterprise workspace to open Chatbots.</PageContent>;
  if (!ACCESS_ROLES.has(workspace.account.role)) return <PageContent><h1 className="text-title">Chatbots</h1><p role="alert" className="mt-1 text-control text-muted-foreground">Only workspace owners and admins can configure the website chatbot.</p></PageContent>;
  return <WebsiteAgentEditor key={workspace.account.id} account={workspace.account} />;
}
