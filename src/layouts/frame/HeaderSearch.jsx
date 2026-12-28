import React from 'react';
import { BookOpen, FileText, Layers, Search } from 'lucide-react';
import { AppInput } from '@/components/ui/input';
import useHeaderSearch from '@/layouts/frame/useHeaderSearch';
import { shortcutLabel } from '@/lib/shortcuts';

const HeaderSearch = () => {
  const {
    searchBoxRef, searchQuery, setSearchQuery, isSearchLoading, searchFailed, searchResults,
    showSearchResults, setShowSearchResults, openBook, openChapter, openPage, handleSearch,
  } = useHeaderSearch();

  return (
    <div className="relative w-full max-w-[380px] shrink" ref={searchBoxRef}>
      <form onSubmit={handleSearch} className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <AppInput
          type="text"
          placeholder="Search books, chapters, pages..."
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          onFocus={() => setShowSearchResults(true)}
          className="h-row w-full pl-9 pr-[70px]"
        />
        {!searchQuery && <kbd aria-hidden="true" className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded-[4px] border border-border px-1.5 font-sans text-tiny leading-5 text-muted-foreground">{shortcutLabel('K')}</kbd>}
      </form>
      {showSearchResults && searchQuery.trim().length >= 2 && (
        <div className="absolute right-0 mt-2 w-[420px] max-w-[60vw] rounded-card border border-border bg-popover shadow-appCard z-50 overflow-hidden">
          {isSearchLoading ? (
            <div className="px-4 py-3 text-sm text-muted-foreground">Searching...</div>
          ) : searchFailed ? (
            <div role="alert" className="px-4 py-3 text-sm text-destructive">Search didn&apos;t load. Please try again.</div>
          ) : (searchResults.books.length === 0 && searchResults.chapters.length === 0 && searchResults.pages.length === 0) ? (
            <div className="px-4 py-3 text-sm text-muted-foreground">No results found.</div>
          ) : (
            <div className="max-h-[420px] overflow-y-auto">
              {searchResults.books.length > 0 && (
                <div className="py-1">
                  <div className="px-4 py-2 text-tiny font-medium text-muted-foreground">Books</div>
                  {searchResults.books.map((book) => (
                    <button
                      key={`book-${book.id}`}
                      type="button"
                      onClick={() => openBook(book.id)}
                      className="w-full px-4 py-2 text-left text-sm hover:bg-accent flex items-center gap-2"
                    >
                      <BookOpen className="h-4 w-4 text-muted-foreground" />
                      <span className="truncate">{book.title}</span>
                    </button>
                  ))}
                </div>
              )}
              {searchResults.chapters.length > 0 && (
                <div className="py-1 border-t border-border/70">
                  <div className="px-4 py-2 text-tiny font-medium text-muted-foreground">Chapters</div>
                  {searchResults.chapters.map((chapter) => (
                    <button
                      key={`chapter-${chapter.id}-${chapter.bookId}`}
                      type="button"
                      onClick={() => openChapter(chapter.bookId, chapter.id)}
                      className="w-full px-4 py-2 text-left text-sm hover:bg-accent flex items-center gap-2"
                    >
                      <Layers className="h-4 w-4 text-muted-foreground" />
                      <span className="truncate">{chapter.title}</span>
                      <span className="text-xs text-muted-foreground truncate">in {chapter.bookTitle}</span>
                    </button>
                  ))}
                </div>
              )}
              {searchResults.pages.length > 0 && (
                <div className="py-1 border-t border-border/70">
                  <div className="px-4 py-2 text-tiny font-medium text-muted-foreground">Pages</div>
                  {searchResults.pages.map((page) => (
                    <button
                      key={`page-${page.pageId}-${page.chapterId}-${page.bookId}`}
                      type="button"
                      onClick={() => openPage(page.bookId, page.chapterId, page.pageId)}
                      className="w-full px-4 py-2 text-left text-sm hover:bg-accent flex items-start gap-2"
                    >
                      <FileText className="h-4 w-4 text-muted-foreground mt-0.5" />
                      <span className="min-w-0">
                        <span className="block truncate">{page.title}</span>
                        <span className="block text-xs text-muted-foreground truncate">
                          in {page.chapterTitle} • {page.bookTitle}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default HeaderSearch;
