import React, { useEffect, useState } from 'react';
import { Draggable, Droppable } from 'react-beautiful-dnd';
import { ArrowLeft, ChevronRight, Edit, GripVertical, PanelLeftClose, Plus } from 'lucide-react';
import HoverDeleteMenu from '@/components/app/HoverDeleteMenu';
import BookCover from '@/components/books/BookCover';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { isPhoneScreen } from '@/hooks/editor/useSidebarResize';
import { compareOrder } from '@/lib/bookPages';

// react-beautiful-dnd is not fully StrictMode-safe in React 18 dev.
// This delays droppable mounting to avoid registry invariant errors.
const StrictModeDroppable = ({ children, ...props }) => {
  const [enabled, setEnabled] = useState(false);

  useEffect(() => {
    const id = requestAnimationFrame(() => setEnabled(true));
    return () => {
      cancelAnimationFrame(id);
      setEnabled(false);
    };
  }, []);

  if (!enabled) return null;
  return <Droppable {...props}>{children}</Droppable>;
};

export default function ChapterSidebar({
  book,
  chapters,
  canEdit,
  isOwner,
  readOnlyRoute,
  viewMode,
  selectedChapterId,
  currentPageId,
  expandedChapters,
  setExpandedChapters,
  sidebar,
  newChapter,
  chapterTitle,
  pageName,
  isDraggingPageRef,
  isAddingPage,
  getSidebarPagesForChapter,
  requestSelectChapter,
  requestSelectPage,
  requestAddPageAfter,
  requestAddPageToChapter,
  setViewMode,
  openDeleteModal,
  onNavigate,
  onEditDetails,
}) {
  const cover = book?.coverImageUrl || book?.coverImage;
  const pageTotal = chapters.reduce((sum, chapter) => sum + getSidebarPagesForChapter(chapter.id).length, 0);
  const counts = `${chapters.length} ${chapters.length === 1 ? 'chapter' : 'chapters'} · ${pageTotal} ${pageTotal === 1 ? 'page' : 'pages'}`;

  // Kept mounted while closed, so a rename that is being typed is not dropped.
  return (
    <>
      {sidebar.open && <div aria-hidden="true" className="absolute inset-0 z-[46] bg-black/40 md:hidden" onClick={() => sidebar.setOpen(false)} />}
      <div
        aria-label="Book contents"
        role="region"
        className={`book-chapters ${sidebar.open ? 'flex' : 'hidden'} max-w-[85vw] shrink-0 flex-col overflow-visible border-r border-border bg-sidebar text-foreground max-md:absolute max-md:inset-y-0 max-md:left-0 max-md:z-50 md:relative md:z-20`}
        style={{ width: sidebar.width }}
      >
          <div
            className={`absolute bottom-0 right-0 top-0 z-30 w-1 cursor-ew-resize transition-colors hover:bg-input ${sidebar.isResizing ? 'bg-input' : 'bg-transparent'}`}
            onMouseDown={(e) => { e.preventDefault(); sidebar.startResizing(e.currentTarget.parentElement.getBoundingClientRect().left); }}
          />
          <div className="flex h-bar shrink-0 items-center justify-between px-2">
            <Button variant="ghost" size="sm" className="gap-1.5 px-2 font-normal text-muted-foreground" onClick={() => onNavigate('/books')}>
              <ArrowLeft aria-hidden="true" className="h-3.5 w-3.5" />
              Your books
            </Button>
            <Button variant="ghost" size="icon" onClick={() => sidebar.setOpen(false)} title="Hide chapters" aria-label="Hide chapters">
              <PanelLeftClose aria-hidden="true" className="h-4 w-4" />
            </Button>
          </div>

          <div className="flex shrink-0 items-start gap-3 px-4 pb-4 pt-1">
            {cover && <BookCover small book={{ bookId: book?.id, title: book?.babyName, coverImage: cover }} alt="Cover" className="w-[42px] shrink-0" />}
            <div className="min-w-0 flex-1">
              <h1 className="line-clamp-2 break-words text-control font-semibold" title={book?.babyName}>{book?.babyName}</h1>
              <p className="mt-0.5 text-tiny text-muted-foreground">{counts}</p>
            </div>
            {isOwner && !readOnlyRoute && (
              <Button variant="ghost" size="icon" onClick={onEditDetails} className="-mr-2 h-7 w-7 shrink-0" title="Edit book details" aria-label="Edit book details">
                <Edit aria-hidden="true" className="h-3.5 w-3.5" />
              </Button>
            )}
          </div>

          <div className="shrink-0 px-4 text-tiny font-medium text-muted-foreground">Chapters</div>
          {!readOnlyRoute && (
            <form onSubmit={newChapter.create} className="flex shrink-0 items-center gap-1 px-2 pt-1.5">
              <Input
                value={newChapter.title}
                onChange={(e) => newChapter.setTitle(e.target.value)}
                placeholder="New chapter..."
                aria-label="New chapter title"
                disabled={!canEdit}
                className="h-control-sm min-w-0 px-2 text-small"
              />
              <Button type="submit" variant="ghost" size="icon" disabled={!canEdit || newChapter.isCreating} title="Add chapter" aria-label="Add chapter" className="chapter-create-btn h-control-sm w-control-sm shrink-0">
                <Plus aria-hidden="true" className="h-4 w-4" />
              </Button>
            </form>
          )}

          <div className="min-h-0 flex-1 overflow-y-auto overflow-x-visible p-2 pb-24">
            <div className="space-y-px">
              {[...chapters].sort((a, b) => compareOrder(a.order, b.order)).map(chapter => (
                <div key={chapter.id}>
                  <div
                    onClick={() => {
                      if (chapterTitle.editingId === chapter.id) return;
                      if (chapterTitle.editingId && chapterTitle.editingId !== chapter.id) {
                        chapterTitle.askBeforeEditing(chapter.id);
                        return;
                      }
                      void requestSelectChapter(chapter.id);
                    }}
                    className={`chapter-sidebar-row group flex min-h-row w-full items-center rounded-control px-1 text-left text-small ${chapterTitle.editingId === chapter.id ? '' : 'cursor-pointer'} ${selectedChapterId === chapter.id && viewMode === 'chapter' ? 'chapter-sidebar-row-active bg-selected font-medium' : 'hover:bg-accent'}`}
                  >
                    <button
                      type="button"
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      aria-label={`${expandedChapters.has(chapter.id) ? 'Hide' : 'Show'} pages of ${chapter.title}`}
                      aria-expanded={expandedChapters.has(chapter.id)}
                      onClick={(e) => {
                        e.stopPropagation();
                        const s = new Set(expandedChapters);
                        s.has(chapter.id) ? s.delete(chapter.id) : s.add(chapter.id);
                        setExpandedChapters(s);
                      }}
                    >
                      <ChevronRight aria-hidden="true" className={`h-3.5 w-3.5 transition-transform ${expandedChapters.has(chapter.id) ? 'rotate-90' : ''}`} />
                    </button>
                    <div className="flex min-w-0 flex-1 items-center">
                      {chapterTitle.editingId === chapter.id ? (
                        <input
                          value={chapterTitle.value}
                          onChange={(e) => chapterTitle.setValue(e.target.value)}
                          onBlur={chapterTitle.blur}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              chapterTitle.save(chapter.id);
                            }
                            if (e.key === 'Escape') {
                              e.preventDefault();
                              chapterTitle.cancel();
                            }
                          }}
                          onClick={(e) => e.stopPropagation()}
                          className="h-[25px] w-full min-w-0 rounded border border-input bg-background px-1.5 text-small focus:outline-none focus:ring-2 focus:ring-ring"
                          autoFocus
                        />
                      ) : (
                        <span
                          className="truncate px-1"
                          title={chapter.title}
                          onDoubleClick={(e) => {
                            if (readOnlyRoute) return;
                            e.stopPropagation();
                            chapterTitle.start(chapter);
                          }}
                        >
                          {chapter.title}
                        </span>
                      )}
                    </div>
                    {canEdit && !readOnlyRoute && chapterTitle.editingId !== chapter.id && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="ml-1 h-6 w-6 shrink-0 opacity-0 transition-opacity focus-visible:opacity-100 group-hover:opacity-100 group-focus-within:opacity-100 max-md:opacity-100 [@media(hover:none)]:opacity-100"
                        title={`New page in ${chapter.title}`}
                        aria-label={`New page in ${chapter.title}`}
                        disabled={isAddingPage}
                        onClick={(e) => {
                          e.stopPropagation();
                          requestAddPageToChapter(chapter.id);
                          if (isPhoneScreen()) sidebar.setOpen(false);
                        }}
                      >
                        <Plus aria-hidden="true" className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {isOwner && !readOnlyRoute && <HoverDeleteMenu side="right" label={`Options for ${chapter.title}`} onDelete={() => openDeleteModal('chapter', chapter)} />}
                  </div>
                  {expandedChapters.has(chapter.id) && (
                    <StrictModeDroppable droppableId={chapter.id} type="PAGE" isDropDisabled={readOnlyRoute || !canEdit}>
                      {(provided, snapshot) => (
                        <div
                          ref={provided.innerRef}
                          {...provided.droppableProps}
                          className={`space-y-px rounded-control pb-1 pl-[27px] transition-colors ${
                            snapshot.isDraggingOver ? 'bg-accent' : ''
                          }`}
                        >
                          {(() => {
                            const chapterPages = getSidebarPagesForChapter(chapter.id);

                            return chapterPages.length > 0 ? chapterPages.map((pageSummary, index) => (
                              <Draggable
                                key={pageSummary.pageId}
                                draggableId={pageSummary.pageId}
                                index={index}
                                isDragDisabled={readOnlyRoute || !canEdit}
                              >
                                {(provided2, snapshot2) => (
                                  <div
                                    ref={provided2.innerRef}
                                    {...provided2.draggableProps}
                                    {...provided2.dragHandleProps}
                                    onClick={() => {
                                      if (isDraggingPageRef.current) return;
                                      if (pageName.editingId === pageSummary.pageId) return;
                                      // Switch to pages view mode
                                      setViewMode('pages');
                                      requestSelectPage(chapter.id, pageSummary.pageId);
                                      if (isPhoneScreen()) sidebar.setOpen(false);
                                    }}
                                    role="button"
                                    tabIndex={0}
                                    className={`chapter-page-row group flex min-h-control-sm w-full cursor-pointer items-center justify-between rounded-control pl-2 pr-1 text-left text-small focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                                      snapshot2.isDragging
                                        ? 'chapter-page-row-dragging bg-popover shadow-md ring-1 ring-border'
                                      : currentPageId === pageSummary.pageId && viewMode === 'pages'
                                          ? 'chapter-page-row-active bg-selected font-medium text-foreground'
                                          : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                                    }`}
                                    style={{
                                      ...provided2.draggableProps.style,
                                      cursor: readOnlyRoute || !canEdit ? 'pointer' : (snapshot2.isDragging ? 'grabbing' : 'grab')
                                    }}
                                  >
                                    <div className="flex min-w-0 flex-1 items-center">
                                      <span className="chapter-page-index-badge mr-1.5 min-w-3 shrink-0 text-tiny font-normal tabular-nums text-muted-foreground">
                                        {index + 1}
                                      </span>
                                      {!readOnlyRoute && canEdit && (
                                        <span
                                          className="chapter-page-drag-handle -ml-1 mr-1 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                                          title="Drag page"
                                        >
                                          <GripVertical className="h-3 w-3" />
                                        </span>
                                      )}
                                      {pageName.editingId === pageSummary.pageId ? (
                                        <input
                                          value={pageName.value}
                                          onChange={(e) => pageName.setValue(e.target.value)}
                                          onBlur={() => pageName.save(chapter.id, pageSummary)}
                                          onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                              e.preventDefault();
                                              pageName.save(chapter.id, pageSummary);
                                            }
                                            if (e.key === 'Escape') {
                                              e.preventDefault();
                                              pageName.cancel();
                                            }
                                          }}
                                          onClick={(e) => e.stopPropagation()}
                                          className="h-[25px] w-full min-w-0 rounded border border-input bg-background px-1.5 text-small text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                                          placeholder="Page name"
                                          autoFocus
                                        />
                                      ) : (
                                        <span
                                          className="truncate"
                                          onDoubleClick={(e) => {
                                            if (readOnlyRoute || !canEdit) return;
                                            e.stopPropagation();
                                            pageName.start(pageSummary);
                                          }}
                                          title={(pageSummary.pageName || '').trim() || pageSummary.shortNote || 'Untitled Page'}
                                        >
                                          {(pageSummary.pageName || '').trim() || pageSummary.shortNote || 'Untitled Page'}
                                        </span>
                                      )}
                                    </div>

                                    {canEdit && !readOnlyRoute && (
                                      <div className="ml-1 flex shrink-0 items-center">
                                        <HoverDeleteMenu side="right" label="Page options" onAddBelow={chapter.id === selectedChapterId ? () => requestAddPageAfter(pageSummary.pageId) : undefined} addDisabled={isAddingPage} onDelete={() => openDeleteModal('page', { ...pageSummary, chapterId: chapter.id, pageIndex: index })} />
                                      </div>
                                    )}
                                  </div>
                                )}
                              </Draggable>
                            )) : <div className="px-2 py-1.5 text-tiny text-muted-foreground">No pages</div>;
                          })()}
                          {provided.placeholder}
                        </div>
                      )}
                    </StrictModeDroppable>
                  )}
                </div>
              ))}

            </div>
          </div>
      </div>
    </>
  );
}
