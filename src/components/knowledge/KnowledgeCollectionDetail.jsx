import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ChevronRight, FolderOpen } from 'lucide-react';
import PageTitle, { PageContent } from '@/components/app/PageTitle';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import CreateCollectionDialog from '@/components/knowledge/CreateCollectionDialog';
import KnowledgeCollectionSwitcher from '@/components/knowledge/KnowledgeCollectionSwitcher';
import KnowledgeUploadDialog from '@/components/knowledge/KnowledgeUploadDialog';
import KnowledgeFilesPreview, { KnowledgeFileSummary } from '@/components/knowledge/KnowledgeFilesPreview';
import { formatKnowledgeFileDate } from '@/components/knowledge/knowledgeFileDisplay';

export default function KnowledgeCollectionDetail({ collection, workspaceFiles, hasFileData, fileState, collectionPath, account, collections, heading, deletionAction, indexingFor, publicationFor, onDeleteFile, onUploadFile, onSaveCollection }) {
  useEffect(() => { heading.current?.focus(); }, [collection?.id, heading]);
  const homePath = collectionPath(null);
  const files = workspaceFiles.filter((file) => file.groupId === collection?.id);

  return <PageContent>
    <nav aria-label="Knowledge Base breadcrumb" className="mb-4 flex min-w-0 items-center gap-1.5 text-control text-muted-foreground">
      <Link to={homePath} className="shrink-0 rounded-sm underline-offset-4 hover:text-foreground hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">Knowledge Base</Link>
      <ChevronRight aria-hidden="true" className="h-4 w-4 shrink-0" />
      <span aria-current="page" className="truncate">{collection?.name || 'Collection unavailable'}</span>
    </nav>

    {!collection ? <Card className="px-5 py-14 text-center">
      <FolderOpen aria-hidden="true" className="mx-auto mb-4 h-6 w-6 text-muted-foreground" />
      <h1 ref={heading} tabIndex={-1} className="text-section focus:outline-none">Collection unavailable</h1>
      <p className="mx-auto mt-1 max-w-lg text-control text-muted-foreground">This collection could not be found in your workspace.</p>
      <Button asChild variant="outline" className="mt-6 gap-1.5"><Link to={homePath}><ArrowLeft aria-hidden="true" className="h-4 w-4" />Back to collections</Link></Button>
    </Card> : <>
      <div className="mb-3">
        <KnowledgeCollectionSwitcher accountId={account.id} collection={collection} collections={collections}
          files={workspaceFiles} hasFileData={hasFileData} collectionPath={collectionPath} indexingFor={indexingFor} onDeleteFile={onDeleteFile} />
      </div>
      <PageTitle headingRef={heading} title={collection.name} description={collection.description || 'No description provided.'} className="mb-3"
        actions={<>
          {onUploadFile && <KnowledgeUploadDialog collections={collections} collectionId={collection.id} onUploadFile={onUploadFile} />}
          {onSaveCollection && <CreateCollectionDialog collections={collections} collection={collection} onSave={onSaveCollection} />}
          {deletionAction}
        </>} />
      <dl className="mb-6 flex flex-wrap gap-x-5 gap-y-1 text-small text-muted-foreground">
        <div className="flex min-w-0 gap-1"><dt>Workspace:</dt><dd className="break-words">{account.name}</dd></div>
        <div className="flex gap-1"><dt>Created:</dt><dd><time dateTime={collection.createdAt}>{formatKnowledgeFileDate(collection.createdAt)}</time></dd></div>
      </dl>
      {fileState}
      {hasFileData && <KnowledgeFileSummary files={files} />}
      {!!files.length && <KnowledgeFilesPreview accountId={account.id} files={files} collections={collections}
        indexingFor={indexingFor} publicationFor={publicationFor} onDeleteFile={onDeleteFile} tableLabel="Collection documents" hideCollection />}
      {/* Keep the upload dialog open through the first file's confirmation. */}
      <Card as="section" hidden={!hasFileData || files.length > 0} aria-labelledby="empty-collection-heading" className="px-5 py-14 text-center">
        <FolderOpen aria-hidden="true" className="mx-auto mb-4 h-6 w-6 text-muted-foreground" />
        <h2 id="empty-collection-heading" className="text-section">No documents yet</h2>
        {onUploadFile && <>
          <p className="mx-auto mt-1 max-w-md text-control text-muted-foreground">Add PDF, DOCX, or Markdown files up to 5 MiB each.</p>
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
      <Button asChild variant="outline" className="mt-6 gap-1.5"><Link to={homePath}><ArrowLeft aria-hidden="true" className="h-4 w-4" />Back to collections</Link></Button>
    </>}
  </PageContent>;
}
