import { Bell, FileText, FolderPlus, Layers, Plus, Settings, UserPlus } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { themeOptions } from '@/components/app/ThemeToggle';
import { useTheme } from '@/context/ThemeContext';
import { dialogRequest } from '@/hooks/useDialogRequest';
import { useRecentBooks } from '@/hooks/useRecentBooks';
import { useTitleSearch } from '@/hooks/useTitleSearch';
import { useSidebarItems } from '@/layouts/frame/useSidebarItems';
import { bookPath } from '@/lib/bookPath';
import { editedLabel } from '@/lib/libraryBooks';

/**
 * Everything the search palette lists for `query`, in groups. An item has an id, a label, an optional
 * `detail`, an icon or a `book` for its cover, and `run`.
 */
export const usePaletteItems = ({ mode, open, query, onUsage }) => {
  const navigate = useNavigate();
  const { theme, setTheme } = useTheme();
  const { isAdmin, canManageWorkspace, pathFor, sections, bottom, hrefFor } = useSidebarItems(mode);
  const recent = useRecentBooks({ enabled: open && !isAdmin });
  // The admin area has no books to search.
  const search = useTitleSearch(open && !isAdmin ? query : '');
  const text = query.trim().toLowerCase();
  const matching = (items) => items.filter((item) => item.label.toLowerCase().includes(text));
  const go = (path, state) => () => navigate(path, state && { state });

  const pages = [
    ...[...sections.flatMap((section) => section.items), ...bottom].map((item) => ({
      id: `page-${item.name}`, label: item.name, icon: item.icon, run: item.action === 'usage' ? onUsage : go(hrefFor(item)),
    })),
    ...(isAdmin ? [] : [
      { id: 'page-notifications', label: 'Notifications', icon: Bell, run: go(pathFor('/notifications')) },
      { id: 'page-settings', label: 'Profile Settings', icon: Settings, run: go(pathFor('/settings')) },
    ]),
  ];

  const actions = [
    ...(isAdmin ? [] : [{ id: 'action-create-book', label: 'Create new book', icon: Plus, run: go('/create-book') }]),
    ...(canManageWorkspace ? [
      { id: 'action-new-collection', label: 'New collection', icon: FolderPlus, run: go(pathFor('/v2/enterprise-home/knowledge-base'), dialogRequest('new-collection')) },
      { id: 'action-invite', label: 'Invite user', icon: UserPlus, run: go(pathFor('/v2/enterprise-home/administration'), dialogRequest('invite')) },
    ] : []),
    ...themeOptions.filter((option) => option.value !== theme).map(({ value, label, icon }) => ({
      id: `action-theme-${value}`, label: `Switch to ${label} theme`, icon, run: () => setTheme(value),
    })),
  ];

  const groups = text ? [
    { heading: 'Books', items: search.results.books.map((book) => ({
      id: `book-${book.id}`, label: book.title, book: { bookId: book.id, title: book.title, coverImage: book.coverImage }, run: go(bookPath(book.id)),
    })) },
    { heading: 'Chapters', items: search.results.chapters.map((chapter) => ({
      id: `chapter-${chapter.bookId}-${chapter.id}`, label: chapter.title, detail: `in ${chapter.bookTitle}`, icon: Layers, run: go(bookPath(chapter.bookId, chapter.id)),
    })) },
    { heading: 'Book pages', items: search.results.pages.map((page) => ({
      id: `book-page-${page.bookId}-${page.chapterId}-${page.pageId}`, label: page.title, detail: `in ${page.chapterTitle} · ${page.bookTitle}`, icon: FileText, run: go(bookPath(page.bookId, page.chapterId, page.pageId)),
    })) },
    { heading: 'Go to', items: matching(pages) },
    { heading: 'Actions', items: matching(actions) },
  ] : [
    { heading: 'Recent books', items: recent.books.map((book) => ({
      id: `book-${book.bookId}`, label: book.title, detail: editedLabel(book.updatedAt), book, run: go(bookPath(book.bookId)),
    })) },
    { heading: 'Actions', items: actions },
    { heading: 'Go to', items: pages },
  ];

  return { groups: groups.filter((group) => group.items.length > 0), pending: search.pending, failed: search.failed, retry: search.retry };
};
