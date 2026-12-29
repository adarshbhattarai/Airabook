import React from 'react';
import { Button } from '@/components/ui/button';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Info,
  ListTree,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { buildUiActionStateKey } from '@/lib/chatUiEvents';
import { convertToEmulatorURL } from '@/lib/pageUtils';

const cardMeta = {
  LIMIT_REACHED: {
    title: 'Limit reached',
    icon: AlertTriangle,
    tone: 'text-warning',
    subtitle: 'Upgrade your plan or free up existing resources.',
  },
  HITL_REQUEST: {
    title: 'Approval needed',
    icon: ShieldAlert,
    tone: 'text-muted-foreground',
    subtitle: 'Choose an option so the workflow can continue.',
  },
  APPROVAL_REQUIRED: {
    title: 'Approval required',
    icon: ShieldAlert,
    tone: 'text-destructive',
    subtitle: 'A write action is paused and waiting for your decision.',
  },
  BOOK_CREATE_RESULT: {
    title: 'Book created',
    icon: BookOpen,
    tone: 'text-success',
    subtitle: 'Your new book is ready.',
  },
  BOOK_LIST: {
    title: 'Books',
    icon: ListTree,
    tone: 'text-muted-foreground',
    subtitle: 'Available books in your account.',
  },
  PAGE_CONTENT_RESULT: {
    title: 'Page content',
    icon: FileText,
    tone: 'text-muted-foreground',
    subtitle: 'Requested page details.',
  },
  MEDIA_RESULT: {
    title: 'Media',
    icon: ImageIcon,
    tone: 'text-muted-foreground',
    subtitle: 'Requested media assets.',
  },
  PLANNER_SUMMARY: {
    title: 'Planner summary',
    icon: ListTree,
    tone: 'text-muted-foreground',
    subtitle: 'Planner execution summary.',
  },
  BOOK_DELETE_RESULT: {
    title: 'Book deleted',
    icon: Trash2,
    tone: 'text-destructive',
    subtitle: 'Book deletion completed.',
  },
};

const formatLimitValue = (value) => {
  if (value === null || value === undefined || value === '') return '-';
  if (typeof value === 'number') return value.toLocaleString();
  return String(value);
};

const asArray = (value) => (Array.isArray(value) ? value : []);
const asString = (value) => (value === null || value === undefined ? '' : String(value));

const ActionButtons = ({
  card,
  actionState = {},
  onAction,
}) => {
  if (!Array.isArray(card.actions) || card.actions.length === 0) return null;
  const approvalPending = card.cardType === 'APPROVAL_REQUIRED'
    && card.actions.some((action, index) => {
      const actionId = action?.id || `action_${index + 1}`;
      return actionState[buildUiActionStateKey(card.id, actionId)]?.status === 'pending';
    });
  const approvalCompleted = card.cardType === 'APPROVAL_REQUIRED'
    && card.actions.some((action, index) => {
      const actionId = action?.id || `action_${index + 1}`;
      return actionState[buildUiActionStateKey(card.id, actionId)]?.status === 'success';
    });
  if (approvalCompleted) return null;
  // One main button per card: the one the backend marks, or else the first.
  const mainIndex = Math.max(0, card.actions.findIndex((action) => action?.kind === 'primary'));
  return (
    <div className="mt-3">
      <div className="flex flex-wrap gap-2">
        {card.actions.map((action, index) => {
          const actionId = action?.id || `action_${index + 1}`;
          const actionKey = buildUiActionStateKey(card.id, actionId);
          const state = actionState[actionKey];
          const isPending = state?.status === 'pending';
          const isSuccess = state?.status === 'success';
          const isError = state?.status === 'error';
          return (
            <div key={actionKey} className="space-y-1">
              <Button
                type="button"
                variant={index === mainIndex ? 'appPrimary' : 'outline'}
                className="max-md:h-10"
                disabled={isPending || approvalPending}
                onClick={() => onAction?.(card, action)}
              >
                {isPending ? 'Working...' : (action.label || actionId)}
              </Button>
              {state?.message ? (
                <div
                  className={`text-small ${
                    isSuccess
                      ? 'text-success'
                      : (isError
                        ? 'text-destructive'
                        : 'text-muted-foreground')
                  }`}
                >
                  {state.message}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
};

const HitlOptions = ({
  card,
  actionState = {},
  onDecision,
}) => {
  const options = Array.isArray(card?.payload?.options) ? card.payload.options : [];
  if (options.length === 0) return null;
  return (
    <div className="mt-3 grid gap-2">
      {options.map((option, index) => {
        const optionId = option?.id || `${index + 1}`;
        const actionKey = buildUiActionStateKey(card.id, optionId);
        const state = actionState[actionKey];
        const isPending = state?.status === 'pending';
        return (
          <div key={actionKey} className="space-y-1">
            <Button
              type="button"
              variant={option?.recommended ? 'appPrimary' : 'outline'}
              className="h-auto min-h-[33px] w-full justify-start whitespace-normal py-1.5 text-left max-md:min-h-[40px]"
              disabled={isPending}
              onClick={() => onDecision?.(card, option, index)}
            >
              {isPending ? 'Submitting...' : option.label}
            </Button>
            {state?.message ? (
              <div
                className={`text-small ${
                  state?.status === 'success'
                    ? 'text-success'
                    : 'text-destructive'
                }`}
              >
                {state.message}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
};

const LimitDetails = ({ payload = {} }) => (
  <div className="mt-2 grid grid-cols-2 gap-2 text-small">
    <div className="rounded-control border border-border px-2.5 py-1.5">
      <div className="text-muted-foreground">Type</div>
      <div className="font-medium">{formatLimitValue(payload.limitType)}</div>
    </div>
    <div className="rounded-control border border-border px-2.5 py-1.5">
      <div className="text-muted-foreground">Plan</div>
      <div className="font-medium">{formatLimitValue(payload.planTier)}</div>
    </div>
    <div className="rounded-control border border-border px-2.5 py-1.5">
      <div className="text-muted-foreground">Current</div>
      <div className="font-medium">{formatLimitValue(payload.currentCount)}</div>
    </div>
    <div className="rounded-control border border-border px-2.5 py-1.5">
      <div className="text-muted-foreground">Allowed</div>
      <div className="font-medium">{formatLimitValue(payload.maxAllowed)}</div>
    </div>
    {payload.blockedOperation ? (
      <div className="col-span-2 rounded-control border border-border px-2.5 py-1.5">
        <div className="text-muted-foreground">Blocked operation</div>
        <div className="font-medium">{formatLimitValue(payload.blockedOperation)}</div>
      </div>
    ) : null}
  </div>
);

const ApprovalDetails = ({ payload = {} }) => (
  <div className="mt-2 space-y-1 text-small">
    <div><span className="font-medium">Operation:</span> {asString(payload.operation || payload.blockedOperation || '-') || '-'}</div>
    {payload.bookId ? <div><span className="font-medium">Book:</span> {payload.bookId}</div> : null}
    {payload.chapterId ? <div><span className="font-medium">Chapter:</span> {payload.chapterId}</div> : null}
    {payload.pageId ? <div><span className="font-medium">Page:</span> {payload.pageId}</div> : null}
    {payload.reason ? <div><span className="font-medium">Reason:</span> {payload.reason}</div> : null}
    {payload.expiresAt ? <div><span className="font-medium">Expires:</span> {payload.expiresAt}</div> : null}
  </div>
);

const BookCreateDetails = ({ payload = {} }) => {
  const chapterIds = asArray(payload.createdChapterIds);
  return (
    <div className="mt-2 space-y-1 text-small">
      <div><span className="font-medium">Title:</span> {asString(payload.title || 'Untitled Book')}</div>
      <div><span className="font-medium">Book ID:</span> {asString(payload.bookId || '-')}</div>
      <div><span className="font-medium">Created chapters:</span> {payload.createdChapterCount ?? chapterIds.length}</div>
      {chapterIds.length > 0 ? (
        <ul className="list-disc pl-4 space-y-0.5">
          {chapterIds.map((chapterId, index) => (
            <li key={`${chapterId}-${index}`} className="break-all">{asString(chapterId)}</li>
          ))}
        </ul>
      ) : null}
    </div>
  );
};

const BookListDetails = ({ payload = {} }) => {
  const books = asArray(payload.books);
  if (books.length === 0) {
    return <div className="mt-2 text-small text-muted-foreground">No books found.</div>;
  }
  return (
    <ul className="mt-2 list-disc pl-4 space-y-1 text-small">
      {books.map((book, index) => {
        const id = asString(book?.bookId || book?.id || '');
        const title = asString(book?.title || book?.babyName || 'Untitled Book');
        return (
          <li key={`${id || title}-${index}`}>
            <span className="font-medium">{title}</span>
            {id ? <span className="text-muted-foreground"> ({id})</span> : null}
          </li>
        );
      })}
    </ul>
  );
};

const PageContentDetails = ({ payload = {} }) => {
  const title = asString(payload.pageTitle || payload.title || '');
  const content = asString(payload.content || payload.plainText || payload.message || '');
  return (
    <div className="mt-2 space-y-1 text-small">
      {title ? <div><span className="font-medium">Title:</span> {title}</div> : null}
      {payload.pageId ? <div><span className="font-medium">Page ID:</span> {payload.pageId}</div> : null}
      {content ? (
        <div className="rounded-control border border-border bg-muted p-2.5 whitespace-pre-wrap max-h-48 overflow-y-auto">
          {content}
        </div>
      ) : null}
    </div>
  );
};

const MediaDetails = ({ payload = {} }) => {
  const items = asArray(payload.items || payload.media || payload.assets);
  if (items.length === 0) {
    return <div className="mt-2 text-small text-muted-foreground">No media items found.</div>;
  }
  return (
    <div className="mt-2 grid grid-cols-2 gap-2">
      {items.slice(0, 8).map((item, index) => {
        const url = convertToEmulatorURL(asString(item?.thumbnailUrl || item?.url || item?.imageUrl || ''));
        const label = asString(item?.name || item?.title || item?.storagePath || `Item ${index + 1}`);
        const type = asString(item?.type || '').toLowerCase();
        return (
          <div key={`${label}-${index}`} className="rounded-control border border-border p-1">
            {url ? (
              type.includes('video') ? (
                <video src={url} className="h-20 w-full rounded object-cover" controls preload="metadata" />
              ) : (
                <img src={url} alt={label} className="h-20 w-full rounded object-cover" />
              )
            ) : (
              <div className="h-20 w-full rounded bg-muted flex items-center justify-center text-tiny text-muted-foreground">No preview</div>
            )}
            <div className="mt-1 truncate text-tiny">{label}</div>
          </div>
        );
      })}
    </div>
  );
};

const PlannerSummaryDetails = ({ payload = {} }) => {
  const warnings = asArray(payload.warnings);
  const summary = asString(payload.summary || payload.message || '');
  return (
    <div className="mt-2 space-y-1 text-small">
      {summary ? <div className="whitespace-pre-wrap">{summary}</div> : null}
      {warnings.length > 0 ? (
        <div>
          <div className="font-medium">Warnings</div>
          <ul className="list-disc pl-4 space-y-0.5">
            {warnings.map((warning, index) => (
              <li key={`${warning}-${index}`}>{asString(warning)}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
};

const BookDeleteDetails = ({ payload = {} }) => (
  <div className="mt-2 space-y-1 text-small">
    {payload.title ? <div><span className="font-medium">Title:</span> {payload.title}</div> : null}
    {payload.bookId ? <div><span className="font-medium">Book ID:</span> {payload.bookId}</div> : null}
    {payload.summary ? <div className="whitespace-pre-wrap">{payload.summary}</div> : null}
  </div>
);

const StreamUiCards = ({
  cards = [],
  actionState = {},
  onAction,
  onDecision,
}) => {
  if (!Array.isArray(cards) || cards.length === 0) return null;
  return (
    <div className="mt-3 space-y-2">
      {cards.map((card, index) => {
        const cardType = String(card?.cardType || '').toUpperCase();
        const payload = card?.payload || {};
        const completedApprovalAction = cardType === 'APPROVAL_REQUIRED'
          ? (card.actions || []).map((action, actionIndex) => {
            const actionId = action?.id || `action_${actionIndex + 1}`;
            const state = actionState[buildUiActionStateKey(card.id, actionId)];
            return state?.status === 'success' ? state : null;
          }).find(Boolean)
          : null;
        const baseMeta = cardMeta[cardType] || {
          title: cardType || 'Notice',
          icon: Info,
          tone: 'text-muted-foreground',
          subtitle: '',
        };
        // An approval with its own heading is written for the user, so its internal names stay out of the card.
        const heading = cardType === 'APPROVAL_REQUIRED' ? asString(payload.heading || '') : '';
        const meta = completedApprovalAction
          ? {
            ...baseMeta,
            title: 'Completed',
            icon: CheckCircle2,
            tone: 'text-success',
          }
          : heading
            ? { ...baseMeta, title: heading, icon: CheckCircle2, tone: 'text-muted-foreground' }
            : baseMeta;
        const Icon = meta.icon;

        return (
          <div
            key={card.id || `${cardType}-${index}`}
            className="rounded-card border border-border bg-card p-4 text-small text-card-foreground"
          >
            <div className="flex items-center gap-2">
              <Icon aria-hidden="true" className={`h-4 w-4 shrink-0 ${meta.tone}`} />
              <div className="text-control font-medium">{meta.title}</div>
            </div>
            <div className="mt-1 text-control leading-relaxed">
              {completedApprovalAction?.message || payload.message || payload.question || meta.subtitle || 'Action required.'}
            </div>

            {cardType === 'LIMIT_REACHED' ? <LimitDetails payload={payload} /> : null}
            {cardType === 'HITL_REQUEST' ? (
              <div className="mt-1 text-small text-muted-foreground">
                {payload.subtitle || (payload.timeoutSec ? `Timeout: ${payload.timeoutSec}s` : '')}
              </div>
            ) : null}
            {cardType === 'APPROVAL_REQUIRED' && !completedApprovalAction && !heading ? <ApprovalDetails payload={payload} /> : null}
            {cardType === 'BOOK_CREATE_RESULT' ? <BookCreateDetails payload={payload} /> : null}
            {cardType === 'BOOK_LIST' ? <BookListDetails payload={payload} /> : null}
            {cardType === 'PAGE_CONTENT_RESULT' ? <PageContentDetails payload={payload} /> : null}
            {cardType === 'MEDIA_RESULT' ? <MediaDetails payload={payload} /> : null}
            {cardType === 'PLANNER_SUMMARY' ? <PlannerSummaryDetails payload={payload} /> : null}
            {cardType === 'BOOK_DELETE_RESULT' ? <BookDeleteDetails payload={payload} /> : null}

            <ActionButtons card={card} actionState={actionState} onAction={onAction} />
            {cardType === 'HITL_REQUEST'
              ? <HitlOptions card={card} actionState={actionState} onDecision={onDecision} />
              : null}

            {payload?.acknowledged ? (
              <div className="mt-2 inline-flex items-center gap-1 text-small text-success">
                <CheckCircle2 className="h-3 w-3" />
                Acknowledged
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
};

export default StreamUiCards;
