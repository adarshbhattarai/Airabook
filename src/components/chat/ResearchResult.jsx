import { useEffect, useRef } from 'react';
import { ExternalLink } from 'lucide-react';
import ReactMarkdown from 'react-markdown';
import { AnswerTable, answerPlugins } from '@/components/chat/answerMarkdown';

const answerParts = { table: AnswerTable };

const MARKUP_TAGS = new Set(['a', 'div', 'span', 'style', 'svg', 'g', 'path', 'circle', 'rect', 'title']);
const MARKUP_ATTRIBUTES = new Set([
  'class', 'dir', 'title', 'role', 'style', 'viewbox', 'width', 'height', 'fill', 'fill-rule',
  'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin', 'd', 'transform', 'cx', 'cy', 'r',
  'x', 'y', 'rx', 'ry', 'xmlns',
]);
const GOOGLE_SEARCH_HOSTS = new Set(['www.google.com', 'google.com', 'vertexaisearch.cloud.google.com']);
const UNSAFE_CSS = /\\|\/\*|@(?:import|namespace|font-face|layer)\b|(?:url|(?:-webkit-)?image-set|image|attr)\s*\(/i;

function webUrl(value) {
  try {
    const url = new URL(value);
    return ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

function GoogleSearchSuggestions({ html }) {
  const host = useRef(null);

  useEffect(() => {
    if (!html || !host.current) return;

    // Parse with an inert template and copy only static markup. Shadow DOM scopes the supplied styles.
    const template = document.createElement('template');
    template.innerHTML = html;
    for (const element of template.content.querySelectorAll('*')) {
      const tag = element.localName.toLowerCase();
      if (!MARKUP_TAGS.has(tag)) {
        element.remove();
        continue;
      }
      if (tag === 'style' && UNSAFE_CSS.test(element.textContent)) {
        element.remove();
        continue;
      }
      const link = tag === 'a' ? webUrl(element.getAttribute('href')) : null;
      for (const { name, value } of [...element.attributes]) {
        const attribute = name.toLowerCase();
        if ((!MARKUP_ATTRIBUTES.has(attribute) && !attribute.startsWith('aria-'))
          || (['style', 'fill', 'stroke'].includes(attribute) && UNSAFE_CSS.test(value))) {
          element.removeAttribute(name);
        }
      }
      if (tag === 'a') {
        if (!link || link.protocol !== 'https:' || !GOOGLE_SEARCH_HOSTS.has(link.hostname)) {
          element.remove();
          continue;
        }
        element.href = link.href;
        element.target = '_blank';
        element.rel = 'noopener noreferrer';
      }
    }
    const shadow = host.current.shadowRoot || host.current.attachShadow({ mode: 'open' });
    shadow.replaceChildren(template.content);
  }, [html]);

  return html ? (
    <div ref={host} role="group" aria-label="Google Search Suggestions" className="w-full overflow-hidden [contain:paint]" />
  ) : null;
}

function citedPassages(answer, citations, index) {
  const passages = citations.flatMap(({ start, end, sourceIndices }) => {
    if (!Array.isArray(sourceIndices) || !sourceIndices.includes(index)
      || !Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end > answer.length || start >= end) {
      return [];
    }
    const text = answer.slice(start, end).trim();
    return text ? [text] : [];
  });
  return [...new Set(passages)].slice(0, 3);
}

export default function ResearchResult({ result }) {
  const { answer, retrievedAt, searchSuggestionsHtml } = result;
  const citations = Array.isArray(result.citations) ? result.citations : [];
  const sources = (Array.isArray(result.sources) ? result.sources : []).flatMap((source) => {
    const url = webUrl(source?.url);
    return url ? [{ ...source, url }] : [];
  });
  const retrieved = retrievedAt ? new Date(retrievedAt) : null;

  return (
    <section aria-label="Web research result" className="space-y-3">
      {retrieved && Number.isFinite(retrieved.getTime()) && (
        <time dateTime={retrievedAt} className="block text-mini text-muted-foreground">
          Searched {retrieved.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
        </time>
      )}
      <div className="book-assistant-answer">
        <ReactMarkdown remarkPlugins={answerPlugins} components={answerParts} skipHtml disallowedElements={['a', 'img']} unwrapDisallowed>
          {answer}
        </ReactMarkdown>
      </div>
      <GoogleSearchSuggestions html={searchSuggestionsHtml} />
      {sources.length > 0 && (
        <details className="rounded-md border border-border/70 px-3 py-2">
          <summary className="cursor-pointer font-medium">Sources ({sources.length})</summary>
          <ol className="mt-2 space-y-3">
            {sources.map(({ index, title, url }) => {
              const passages = citedPassages(answer, citations, index);
              return (
                <li key={index}>
                  <a href={url.href} target="_blank" rel="noopener noreferrer"
                    className="inline-flex items-baseline gap-1.5">
                    {title || url.hostname}
                    <ExternalLink aria-hidden="true" className="h-3 w-3 shrink-0" />
                  </a>
                  {passages.length > 0 && (
                    <ul className="mt-1 text-xs text-muted-foreground">
                      {passages.map((passage) => <li key={passage}>{passage}</li>)}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
        </details>
      )}
    </section>
  );
}
