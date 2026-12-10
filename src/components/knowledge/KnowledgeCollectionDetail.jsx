import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ChevronRight, FolderOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import CreateCollectionDialog from '@/components/knowledge/CreateCollectionDialog';
import KnowledgeCollectionSwitcher from '@/components/knowledge/KnowledgeCollectionSwitcher';
import KnowledgeUploadDialog from '@/components/knowledge/KnowledgeUploadDialog';
import KnowledgeFilesPreview, { KnowledgeFileSummary } from '@/components/knowledge/KnowledgeFilesPreview';
import { KnowledgeDocumentTableSkeleton } from '@/components/knowledge/KnowledgeLoading';

export default function KnowledgeCollectionDetail({ collection, workspaceFiles, hasFileData, fileState, loadingFiles, collectionPath, account, collections, heading, deletionAction, indexingFor, onDeleteFile, onUploadFile, onSaveCollection }) {
  useEffect(() => { heading.current?.focus(); }, [collection?.id, heading]);
  const homePath = collectionPath(null);
  const files = workspaceFiles.filter((file) => file.groupId === collection?.id);

  return <div className="mx-auto max-w-[1480px] px-5 py-7 sm:px-8 sm:py-9 xl:px-12">
    <nav aria-label="Knowledge Base breadcrumb" className="mb-6 flex min-w-0 items-center gap-2 text-base text-muted-foreground">
      <Link to={homePath} className="shrink-0 rounded-sm text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Knowledge Base</Link>
      <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0" />
      <span aria-current="page" className="truncate">{collection?.name || 'Collection unavailable'}</span>
    </nav>

    {!collection ? <Card className="px-5 py-14 text-center">
      <FolderOpen aria-hidden="true" className="mx-auto mb-4 h-10 w-10 text-primary" />
      <h1 ref={heading} tabIndex={-1} className="text-xl font-semibold focus:outline-none">Collection unavailable</h1>
      <p className="mx-auto mt-3 max-w-lg text-base leading-6 text-muted-foreground">This collection could not be found in your workspace.</p>
      <Button asChild variant="outline" className="mt-6 gap-2"><Link to={homePath}><ArrowLeft aria-hidden="true" className="h-4 w-4" />Back to collections</Link></Button>
    </Card> : <>
      <div className="mb-7 flex flex-col items-start justify-between gap-4 sm:flex-row">
        <div className="min-w-0 flex-1">
          <div className="mb-3 flex flex-wrap items-center gap-3">
            <KnowledgeCollectionSwitcher accountId={account.id} collection={collection} collections={collections}
              files={workspaceFiles} hasFileData={hasFileData} collectionPath={collectionPath} indexingFor={indexingFor} onDeleteFile={onDeleteFile} />
          </div>
          <h1 ref={heading} tabIndex={-1} className="break-words text-2xl font-semibold tracking-[-0.035em] text-foreground focus:outline-none sm:text-3xl">{collection.name}</h1>
          <p className="mt-3 max-w-3xl whitespace-pre-wrap break-words text-base leading-6 text-muted-foreground">{collection.description || 'No description provided.'}</p>
          <dl className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-muted-foreground">
            <div className="flex min-w-0 gap-1"><dt>Workspace:</dt><dd className="break-words">{account.name}</dd></div>
            <div className="flex gap-1"><dt>Created:</dt><dd><time dateTime={collection.createdAt}>{new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', year: 'numeric' }).format(new Date(collection.createdAt))}</time></dd></div>
          </dl>
        </div>
        <div className="flex flex-wrap items-center gap-2 sm:max-w-sm sm:justify-end">
          {(onUploadFile || onSaveCollection) && <div className="grid max-w-full auto-cols-fr gap-2 min-[360px]:grid-flow-col">
            {onUploadFile && <KnowledgeUploadDialog collections={collections} collectionId={collection.id} onUploadFile={onUploadFile} triggerSize="sm" />}
            {onSaveCollection && <CreateCollectionDialog collections={collections} collection={collection} onSave={onSaveCollection} />}
          </div>}
          {deletionAction}
        </div>
      </div>
      {fileState}
      {hasFileData && <KnowledgeFileSummary files={files} />}
      {loadingFiles && <KnowledgeDocumentTableSkeleton />}
      {!!files.length && <KnowledgeFilesPreview accountId={account.id} files={files} collections={collections}
        indexingFor={indexingFor} onDeleteFile={onDeleteFile} tableLabel="Collection documents" hideCollection />}
      {/* Keep the upload dialog open through the first file's confirmation. */}
      <Card as="section" hidden={!hasFileData || files.length > 0} aria-labelledby="empty-collection-heading" className="px-5 py-14 text-center">
        <FolderOpen aria-hidden="true" className="mx-auto mb-4 h-10 w-10 text-primary" />
        <h2 id="empty-collection-heading" className="text-lg font-semibold">No documents yet</h2>
        {onUploadFile && <>
          <p className="mx-auto mt-2 max-w-md text-base leading-6 text-muted-foreground">Add PDF, DOCX, or Markdown files up to 5 MiB each.</p>
          <div className="mt-5">
            <KnowledgeUploadDialog collections={collections} collectionId={collection.id} onUploadFile={onUploadFile} triggerLabel="Add documents"
              onCloseAutoFocus={(event) => {
                if (!files.length) return;
                event.preventDefault();
                heading.current?.focus();
              }} />
          </div>
        </>}
      </Card>
      <Button asChild variant="outline" className="mt-6 gap-2"><Link to={homePath}><ArrowLeft aria-hidden="true" className="h-4 w-4" />Back to collections</Link></Button>
    </>}
  </div>;
}
