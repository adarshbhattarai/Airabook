import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Folder } from 'lucide-react';
import { EmptyState, ErrorState } from '@/components/app/PageStates';
import PageTitle, { PageContent } from '@/components/app/PageTitle';
import AccountFileDeleteDialog from '@/components/files/AccountFileDeleteDialog';
import AccountFileFilters from '@/components/files/AccountFileFilters';
import AccountFilesTable, { AccountFilesSkeleton } from '@/components/files/AccountFilesTable';
import FilePreviewDialog from '@/components/files/FilePreviewDialog';
import FileToBookDialog from '@/components/files/FileToBookDialog';
import FileUploadControl from '@/components/files/FileUploadControl';
import useFilePreview from '@/components/files/useFilePreview';
import useFileReading from '@/components/files/useFileReading';
import useFileToBook from '@/components/files/useFileToBook';
import { useToast } from '@/components/ui/use-toast';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import { linkedBooks } from '@/lib/fileBooks';
import { deleteAccountFile, isAccountFileCleanupPending, listAccountFilesPage } from '@/services/accountFilesService';

const MyFiles = () => {
  const { user, appUser } = useAuth();
  const workspace = useWorkspace();
  const accountId = workspace?.account?.id || workspace?.personalAccount?.id || '';
  const accountPending = !accountId && !!workspace?.accountsPending;
  const { toast } = useToast();
  const [files, setFiles] = useState([]);
  const [filter, setFilter] = useState('all');
  const [documentType, setDocumentType] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [minSizeMb, setMinSizeMb] = useState('');
  const [maxSizeMb, setMaxSizeMb] = useState('');
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(25);
  const [sortBy, setSortBy] = useState('createdAt');
  const [direction, setDirection] = useState('desc');
  const [pageInfo, setPageInfo] = useState({ page: 0, size: 25, totalItems: 0, totalPages: 0, hasNext: false, hasPrevious: false });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [fileToDelete, setFileToDelete] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const requestId = useRef(0);
  const reading = useFileReading({ accountId, setFiles });
  const preview = useFilePreview({ accountId });
  const { previewFile, closePreview } = preview;

  const accessibleBooks = useMemo(() => {
    const seen = new Set();
    return (appUser?.accessibleBookIds || []).map((item) => {
      if (typeof item === 'string') return { bookId: item, title: 'Untitled book' };
      return {
        ...item,
        bookId: String(item?.bookId || item?.id || ''),
        title: String(item?.title || item?.babyName || 'Untitled book'),
      };
    }).filter((book) => {
      if (!book.bookId || seen.has(book.bookId)) return false;
      if (book.accountId && String(book.accountId) !== String(accountId)) return false;
      seen.add(book.bookId);
      return true;
    }).sort((left, right) => left.title.localeCompare(right.title, undefined, { sensitivity: 'base' }));
  }, [appUser?.accessibleBookIds, accountId]);

  useEffect(() => {
    const timeout = window.setTimeout(() => {
      const nextSearch = searchInput.trim();
      if (nextSearch !== search) {
        setSearch(nextSearch);
        setPage(0);
      }
    }, 250);
    return () => window.clearTimeout(timeout);
  }, [searchInput, search]);

  const minSizeBytes = minSizeMb === '' ? undefined : Math.round(Number(minSizeMb) * 1024 * 1024);
  const maxSizeBytes = maxSizeMb === '' ? undefined : Math.round(Number(maxSizeMb) * 1024 * 1024);
  const invalidSizeRange = (minSizeMb !== '' && (!Number.isFinite(Number(minSizeMb)) || Number(minSizeMb) < 0))
    || (maxSizeMb !== '' && (!Number.isFinite(Number(maxSizeMb)) || Number(maxSizeMb) < 0))
    || (minSizeMb !== '' && maxSizeMb !== '' && Number(minSizeMb) > Number(maxSizeMb));

  const load = useCallback(async (requestedPage = page, { quiet = false } = {}) => {
    const currentRequestId = ++requestId.current;
    if (!accountId) {
      setFiles([]);
      setPageInfo({ page: 0, size: pageSize, totalItems: 0, totalPages: 0, hasNext: false, hasPrevious: false });
      // Until the account is known, keep the placeholder instead of claiming there are no files.
      setLoading(accountPending);
      return;
    }
    if (invalidSizeRange) {
      setFiles([]);
      setPageInfo({ page: 0, size: pageSize, totalItems: 0, totalPages: 0, hasNext: false, hasPrevious: false });
      setLoading(false);
      setError('');
      return;
    }

    if (!quiet) setLoading(true);
    setError('');
    try {
      const result = await listAccountFilesPage({
        accountId,
        page: requestedPage,
        size: pageSize,
        sortBy,
        direction,
        documentType: documentType || undefined,
        location: filter,
        minSizeBytes,
        maxSizeBytes,
        q: search || undefined,
      });
      if (currentRequestId !== requestId.current) return;
      if (result.totalItems > 0 && requestedPage >= result.totalPages) {
        setPage(Math.max(0, result.totalPages - 1));
        return;
      }
      setFiles(result.items);
      setPageInfo(result);
    } catch (err) {
      if (currentRequestId !== requestId.current) return;
      setError(err?.message || 'Could not load your files.');
    } finally {
      if (currentRequestId === requestId.current) setLoading(false);
    }
  }, [accountId, accountPending, page, pageSize, sortBy, direction, documentType, filter, minSizeBytes, maxSizeBytes, search, invalidSizeRange]);

  useEffect(() => { void load(); }, [load]);

  const toBook = useFileToBook({ accountId, accessibleBooks, onStarted: () => { void load(); } });

  // While a file is still becoming a book, refresh the list so its progress and link appear.
  const importRunning = files.some((file) => linkedBooks(file, accessibleBooks).some((book) => book.running));
  useEffect(() => {
    if (!importRunning) return undefined;
    const timer = window.setInterval(() => { void load(undefined, { quiet: true }); }, 10000);
    return () => window.clearInterval(timer);
  }, [importRunning, load]);

  const changeFilter = (nextFilter) => {
    setFilter(nextFilter);
    setPage(0);
  };

  const changeSort = (nextSortBy) => {
    setPage(0);
    if (sortBy === nextSortBy) {
      setDirection((current) => current === 'asc' ? 'desc' : 'asc');
    } else {
      setSortBy(nextSortBy);
      setDirection(nextSortBy === 'createdAt' ? 'desc' : 'asc');
    }
  };

  // Read the preview's books from the latest list, so a running import's status updates while the preview is open.
  const previewBooks = useMemo(() => linkedBooks(files.find((file) => file.id === previewFile?.id) || previewFile, accessibleBooks),
    [files, previewFile, accessibleBooks]);

  const confirmDeleteFile = async () => {
    if (!fileToDelete) return;
    setDeleting(true);
    setDeleteError('');
    try {
      await deleteAccountFile({ accountId, fileId: fileToDelete.id });
      if (previewFile?.id === fileToDelete.id) closePreview();
      toast({
        title: 'File deleted',
        description: `“${fileToDelete.name}” was permanently deleted from My files and its linked locations.`,
      });
      setFileToDelete(null);
      if (files.length === 1 && page > 0) setPage((current) => Math.max(0, current - 1));
      else await load();
    } catch (err) {
      if (isAccountFileCleanupPending(err)) {
        if (previewFile?.id === fileToDelete.id) closePreview();
        setFileToDelete(null);
        toast({
          title: 'File removed from My files',
          description: 'Storage cleanup is still finishing. The file is hidden while the backend retries cleanup.',
        });
        await load();
      } else {
        setDeleteError(err?.message || 'Could not delete this file.');
      }
    } finally {
      setDeleting(false);
    }
  };

  const hasActiveFilters = filter !== 'all' || !!documentType || !!search || minSizeMb !== '' || maxSizeMb !== '';
  const totalItems = pageInfo.totalItems || 0;

  return <PageContent>
    <PageTitle title="My files" description="Files you upload stay here so you can attach them to conversations and pages."
      actions={<FileUploadControl accountId={accountId} scope="library" label="Upload files" buttonVariant="default" buttonClassName="" onChange={(uploads) => { if (uploads.some((file) => file.id)) { setPage(0); void load(0); } }} />} />

    <AccountFileFilters filter={filter} onFilterChange={changeFilter} onRefresh={() => void load()} loading={loading}
      searchInput={searchInput} setSearchInput={setSearchInput} documentType={documentType} setDocumentType={setDocumentType}
      minSizeMb={minSizeMb} setMinSizeMb={setMinSizeMb} maxSizeMb={maxSizeMb} setMaxSizeMb={setMaxSizeMb} setPage={setPage} listId="my-files-list" />
    {invalidSizeRange && <p role="alert" className="mb-3 text-control text-destructive">Enter a valid size range. The minimum cannot be greater than the maximum.</p>}

    <div id="my-files-list">
      {loading ? <AccountFilesSkeleton />
        : error ? <ErrorState title="Your files could not be loaded" description={error} onRetry={() => void load()} />
          : totalItems === 0 ? <EmptyState icon={Folder} title={hasActiveFilters ? 'No files match these filters' : 'No files yet'}
            description={hasActiveFilters ? 'Try changing or clearing a filter.' : 'Upload a PDF, Markdown file, or Word document to get started.'} />
            : <AccountFilesTable files={files} accessibleBooks={accessibleBooks} sortBy={sortBy} direction={direction} onSort={changeSort}
            pageInfo={pageInfo} pageSize={pageSize} loading={loading} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(0); }}
            reading={reading} onOpen={preview.setPreviewFile} onCreateBook={toBook.startExecute} onDelete={(file) => { setFileToDelete(file); setDeleteError(''); }} />}
    </div>
    <FilePreviewDialog preview={preview} books={previewBooks} onCreateBook={toBook.startExecute} />
    <AccountFileDeleteDialog
      file={fileToDelete} deleting={deleting} error={deleteError}
      onCancel={() => { setFileToDelete(null); setDeleteError(''); }}
      onConfirm={confirmDeleteFile}
    />
    <FileToBookDialog form={toBook} accessibleBooks={accessibleBooks} />
    <span className="sr-only">Signed in as {user?.displayName || user?.email || 'user'}</span>
  </PageContent>;
};

export default MyFiles;
