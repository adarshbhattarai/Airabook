import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { errorBody, normalizeConfiguration, requestConfiguration } from '@/components/chatbots/chatbotConfiguration';
import { knowledgeCollectionsOptions } from '@/services/enterpriseQueries';
import {
  getWebsiteAgent, previewWebsiteAgent, publishWebsiteAgent, websiteAgentKey,
} from '@/services/websiteAgentService';

/** The chatbot settings being edited, with publishing, conflicts and the preview question. */
export default function useChatbotEditor({ uid, account }) {
  const queryClient = useQueryClient();
  const queryKey = websiteAgentKey(uid, account.id);
  const agentQuery = useQuery({
    queryKey,
    queryFn: ({ signal }) => getWebsiteAgent({ accountId: account.id, signal }),
    staleTime: Infinity,
  });
  const collectionsQuery = useQuery(knowledgeCollectionsOptions(uid, account.id));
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

  return {
    agentQuery, collectionsQuery, collections, configuration, updateConfiguration, updateStyle, updateFallback, toggleCollection,
    activeTab, setActiveTab, fieldErrors, fieldRefs, publicationId, publishedAt, announcement,
    publish, publishing, publishError, retrying: Boolean(pendingAttempt.current), conflict, reloadLatest, reloadBusy, previewQuestion,
  };
}
