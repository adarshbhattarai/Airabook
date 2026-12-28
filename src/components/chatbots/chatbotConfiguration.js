export const ACCENTS = [
  { name: 'Blue', value: '#224DAB' },
  { name: 'Violet', value: '#673BB0' },
  { name: 'Green', value: '#176348' },
];

export const normalizeConfiguration = (value = {}) => ({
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

export const requestConfiguration = (configuration) => ({
  ...configuration,
  instructions: configuration.instructions.trim(),
  collectionIds: [...configuration.collectionIds],
  fallback: {
    showContact: configuration.fallback.showContact,
    contactText: configuration.fallback.contactText.trim() || null,
    phoneNumber: configuration.fallback.phoneNumber.trim() || null,
  },
});

export const errorBody = (error) => error?.response?.error || error?.response?.data?.error || {};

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
