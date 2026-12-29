import { apiService } from '@/services/ApiService';
import { SERVICE_ENDPOINTS, buildServiceUrl } from '@/config/serviceEndpoints';

const ABSOLUTE_URL_PATTERN = /^[a-zA-Z][a-zA-Z\d+\-.]*:\/\//;
const BARE_HOST_PATTERN = /^(localhost|127\.0\.0\.1|\[::1\]|(?:\d{1,3}\.){3}\d{1,3}|(?:[a-zA-Z0-9-]+\.)+[a-zA-Z]{2,})(:\d+)?(?:\/.*)?$/i;

export const unwrapResponse = (payload) => {
  if (payload && typeof payload === 'object' && 'data' in payload) {
    return payload.data;
  }
  return payload;
};

const replacePathParam = (template, key, value) => template.replace(`{${key}}`, encodeURIComponent(value));

const normalizeRequestBase = (url) => {
  const raw = typeof url === 'string' ? url.trim() : '';
  if (!raw) return '';
  if (raw.startsWith('/')) return raw;
  if (ABSOLUTE_URL_PATTERN.test(raw)) return raw;
  if (BARE_HOST_PATTERN.test(raw)) {
    const protocol = typeof window !== 'undefined' ? (window.location?.protocol || 'https:') : 'https:';
    return `${protocol}//${raw}`;
  }
  return raw;
};

const withQuery = (url, params = {}) => {
  const normalizedUrl = normalizeRequestBase(url);

  try {
    const target = new URL(normalizedUrl, window.location.origin);
    Object.entries(params).forEach(([key, value]) => {
      if (value == null || value === '') return;
      target.searchParams.set(key, value);
    });
    return target.toString();
  } catch {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value == null || value === '') return;
      searchParams.set(key, value);
    });

    const query = searchParams.toString();
    if (!query) return normalizedUrl || '/';

    const separator = (normalizedUrl || '').includes('?') ? '&' : '?';
    return `${normalizedUrl || '/'}${separator}${query}`;
  }
};

export const springUrl = (pathTemplate, pathParams = {}, queryParams = {}) => {
  let resolvedPath = pathTemplate;
  Object.entries(pathParams).forEach(([key, value]) => {
    resolvedPath = replacePathParam(resolvedPath, key, value);
  });

  const baseUrl = buildServiceUrl(SERVICE_ENDPOINTS.spring.baseUrl, resolvedPath);
  return withQuery(baseUrl, queryParams);
};

const parseErrorResponse = async (response) => {
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const json = await response.json();
    const message = json?.details || json?.message || json?.error || `Request failed with ${response.status}`;
    const error = new Error(message);
    error.status = response.status;
    error.response = json;
    throw error;
  }

  const text = await response.text();
  const error = new Error(text || `Request failed with ${response.status}`);
  error.status = response.status;
  throw error;
};

const parseSseEvent = (rawEvent) => {
  const lines = rawEvent.split('\n');
  let event = 'message';
  const dataLines = [];

  for (const line of lines) {
    if (!line || line.startsWith(':')) continue;
    if (line.startsWith('event:')) {
      event = line.replace('event:', '').trim();
      continue;
    }
    if (line.startsWith('data:')) {
      dataLines.push(line.replace('data:', '').trim());
    }
  }

  if (dataLines.length === 0) return null;
  const dataString = dataLines.join('\n');
  try {
    return { event, data: JSON.parse(dataString) };
  } catch {
    return { event, data: { text: dataString } };
  }
};

const normalizeJobPayload = (payload) => unwrapResponse(payload) || null;

const normalizeTransportError = (error, fallbackMessage) => {
  if (!error || error.name === 'AbortError') {
    return error;
  }

  const message = typeof error.message === 'string' ? error.message : '';
  if (
    /expected pattern/i.test(message)
    || /failed to construct 'url'/i.test(message)
    || /invalid url/i.test(message)
  ) {
    const normalizedError = new Error(
      fallbackMessage || 'Movies could not reach the video service. Check the Spring API URL configuration and refresh the page.'
    );
    normalizedError.cause = error;
    return normalizedError;
  }

  return error;
};

export const request = async (url, { method = 'GET', body, signal, headers = {} } = {}) => {
  const token = await apiService.getAuthToken();
  let response;
  try {
    response = await fetch(url, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...headers,
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body == null ? undefined : JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw normalizeTransportError(error);
  }

  if (!response.ok) {
    await parseErrorResponse(response);
  }

  return response;
};

const pageClipAttempts = new Map();

export const createPageClip = async (payload) => {
  const fingerprint = JSON.stringify(payload);
  const now = Date.now();
  for (const [request, attempt] of pageClipAttempts) {
    if (attempt.expiresAt <= now) pageClipAttempts.delete(request);
  }
  const attempt = pageClipAttempts.get(fingerprint)
    ?? { key: crypto.randomUUID(), expiresAt: now + 20 * 60 * 1000 };
  pageClipAttempts.set(fingerprint, attempt);

  const response = await request(
    springUrl(SERVICE_ENDPOINTS.spring.paths.videoPageClipsCreate),
    { method: 'POST', body: payload, headers: { 'Idempotency-Key': attempt.key } },
  );
  const job = normalizeJobPayload(await response.json());
  if (job?.jobId) pageClipAttempts.delete(fingerprint);
  return job;
};

export const MANIM_VIDEO_MODEL = {
  id: 'manim',
  label: 'Manim',
  kind: 'video',
  presets: ['summarize', 'animated_shapes'],
  supportsRenderQuality: true,
};

export const VEO_VIDEO_MODEL = {
  id: 'veo',
  label: 'Google Veo',
  kind: 'video',
  presets: ['summarize'],
  supportsRenderQuality: false,
};

export const listVideoModels = async ({ signal } = {}) => {
  const response = await request(
    springUrl(SERVICE_ENDPOINTS.spring.paths.videoModels, {}, { details: true }),
    { signal },
  );
  const models = unwrapResponse(await response.json());
  if (!Array.isArray(models)) throw new Error('The video service did not return a model list.');

  return models.map((model) => {
    if (model === MANIM_VIDEO_MODEL.id) return MANIM_VIDEO_MODEL;
    if (model === VEO_VIDEO_MODEL.id) return VEO_VIDEO_MODEL;
    if (typeof model === 'string') {
      return { id: model, label: model, kind: 'video', presets: ['summarize'] };
    }
    return model;
  }).filter((model) => model?.id && model.label && ['video', 'planning'].includes(model.kind));
};

/**
 * Lists the saved page images Veo can start from and the one the planner suggests.
 * `suggestedImageId` is null when no image fits the clip.
 */
export const suggestReferenceImages = async ({ bookId, chapterId, pageId, instruction, planningModel, signal }) => {
  const response = await request(
    springUrl(SERVICE_ENDPOINTS.spring.paths.videoReferenceImages),
    {
      method: 'POST',
      body: {
        bookId,
        chapterId,
        pageId,
        ...(instruction && { instruction }),
        ...(planningModel && { planningModel }),
      },
      signal,
    },
  );
  const result = unwrapResponse(await response.json());
  return {
    images: Array.isArray(result?.images) ? result.images.filter((image) => image?.id) : [],
    suggestedImageId: typeof result?.suggestedImageId === 'string' ? result.suggestedImageId : null,
  };
};

export const revisePageClip = async ({ bookId, jobId, instruction }) => {
  const response = await request(
    springUrl(
      SERVICE_ENDPOINTS.spring.paths.videoPageClipsRevise,
      { jobId },
      { bookId }
    ),
    { method: 'POST', body: { instruction } }
  );
  const json = await response.json();
  return normalizeJobPayload(json);
};

export const renderPageClip = async ({ bookId, jobId, quality = 'medium' } = {}) => {
  const response = await request(
    springUrl(
      SERVICE_ENDPOINTS.spring.paths.videoPageClipsRender,
      { jobId },
      { bookId }
    ),
    { method: 'POST', body: { quality } }
  );
  const json = await response.json();
  return normalizeJobPayload(json);
};

export const updatePageClipCode = async ({ bookId, jobId, manimCode }) => {
  const response = await request(
    springUrl(
      SERVICE_ENDPOINTS.spring.paths.videoPageClipsCode,
      { jobId },
      { bookId }
    ),
    { method: 'POST', body: { manimCode } }
  );
  const json = await response.json();
  return normalizeJobPayload(json);
};

export const getPageClip = async ({ bookId, jobId, signal }) => {
  const response = await request(
    springUrl(
      SERVICE_ENDPOINTS.spring.paths.videoPageClipsById,
      { jobId },
      { bookId }
    ),
    { signal },
  );
  const json = await response.json();
  return normalizeJobPayload(json);
};

export const listPageClipsForBook = async (bookId, { signal } = {}) => {
  const response = await request(
    springUrl(
      SERVICE_ENDPOINTS.spring.paths.videoPageClipsByBook,
      { bookId }
    ),
    { signal }
  );
  const json = await response.json();
  return unwrapResponse(json)?.jobs || [];
};

/**
 * Movie status of several books in one call, for the Books library cards and the book header.
 * Returns a map of bookId to summary; books the user cannot read are left out by the server.
 */
export const listBookVideoSummaries = async (bookIds, { signal } = {}) => {
  const ids = [...new Set((bookIds || []).filter(Boolean))];
  if (!ids.length) return {};
  const params = new URLSearchParams();
  ids.forEach((id) => params.append('bookIds', id));
  const response = await request(
    `${springUrl(SERVICE_ENDPOINTS.spring.paths.videoBookSummaries)}?${params.toString()}`,
    { signal },
  );
  const json = await response.json();
  const books = unwrapResponse(json)?.books || [];
  return Object.fromEntries(books.filter((book) => book?.bookId).map((book) => [book.bookId, book]));
};

/** Reads a Spring event stream until it closes. An `error` event ends it with an exception. */
export const readEventStream = async (response, onEvent) => {
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    let separatorIndex = buffer.indexOf('\n\n');

    while (separatorIndex !== -1) {
      const rawEvent = buffer.slice(0, separatorIndex).replace(/\r/g, '').trim();
      buffer = buffer.slice(separatorIndex + 2);
      separatorIndex = buffer.indexOf('\n\n');

      if (!rawEvent) continue;
      const parsed = parseSseEvent(rawEvent);
      if (!parsed) continue;

      const payload = parsed.data || {};
      const eventName = payload?.type || parsed.event || 'message';
      onEvent(eventName, payload);

      if (eventName === 'error') {
        const error = new Error(payload?.message || 'Video stream failed.');
        error.response = payload;
        throw error;
      }
    }
  }
};

export const streamPageClip = async ({ bookId, jobId, onEvent, signal }) => {
  const token = await apiService.getAuthToken();
  let response;
  try {
    response = await fetch(
      springUrl(
        SERVICE_ENDPOINTS.spring.paths.videoPageClipsStream,
        { jobId },
        { bookId }
      ),
      {
        method: 'GET',
        headers: {
          Accept: 'text/event-stream',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        signal,
      }
    );
  } catch (error) {
    throw normalizeTransportError(
      error,
      'Movies could not open live video updates. Check the Spring API URL configuration and try again.'
    );
  }

  if (!response.ok) {
    await parseErrorResponse(response);
  }

  const contentType = response.headers.get('content-type') || '';
  if (!contentType.includes('text/event-stream') || !response.body) {
    const json = await response.json();
    const job = normalizeJobPayload(json);
    onEvent?.('snapshot', { jobId, status: job?.status, job });
    return job;
  }

  let latestJob = null;
  await readEventStream(response, (eventName, payload) => {
    if (payload.job) latestJob = payload.job;
    onEvent?.(eventName, payload);
  });
  return latestJob;
};
