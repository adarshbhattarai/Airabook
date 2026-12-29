import React, { useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FolderOpen, LayoutGrid, List, Search } from 'lucide-react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { useWorkspace } from '@/context/WorkspaceContext';
import PageTitle, { PageContent } from '@/components/app/PageTitle';
import { Card } from '@/components/ui/card';
import { LoadingRegion, Skeleton, SkeletonCardGrid } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { pillTabClass } from '@/components/ui/tabs';
import CreateCollectionDialog from '@/components/knowledge/CreateCollectionDialog';
import KnowledgeFilesPreview, { KnowledgeFileSummary } from '@/components/knowledge/KnowledgeFilesPreview';
import KnowledgeUploadDialog from '@/components/knowledge/KnowledgeUploadDialog';
import KnowledgeCollectionDetail from '@/components/knowledge/KnowledgeCollectionDetail';
import KnowledgeCollectionCard from '@/components/knowledge/KnowledgeCollectionCard';
import useKnowledgeCollectionDeletion from '@/components/knowledge/useKnowledgeCollectionDeletion';
import useKnowledgeFileDeletion from '@/components/knowledge/useKnowledgeFileDeletion';
import { useDialogRequest } from '@/hooks/useDialogRequest';
import useKnowledgeFileIndexing from '@/hooks/useKnowledgeFileIndexing';
import useKnowledgeFilePublication from '@/hooks/useKnowledgeFilePublication';
import { knowledgeCollectionsOptions, knowledgeFilesOptions } from '@/services/enterpriseQueries';
import { createKnowledgeGroup, updateKnowledgeGroup } from '@/services/knowledgeGroupsService';
import { uploadAccountFile } from '@/services/accountFilesService';

// Spring also returns 404 when a workspace is no longer visible to this user.
const isWorkspaceAccessError = (error) => [401, 403, 404].includes(error?.status);

function KnowledgeBaseWorkspace({ account }) {
  const { user } = useAuth();
  const client = useQueryClient();
  const canManageCollections = ['OWNER', 'ADMIN'].includes(account.role);
  const options = knowledgeCollectionsOptions(user?.uid, account.id);
  const collectionsQuery = useQuery(options);
  const hasCollectionData = !!collectionsQuery.data && !isWorkspaceAccessError(collectionsQuery.error);
  const collections = hasCollectionData ? collectionsQuery.data : [];
  const fileOptions = knowledgeFilesOptions(user?.uid, account.id);
  const filesQuery = useQuery({ ...fileOptions, enabled: hasCollectionData });
  const fileAccessDenied = isWorkspaceAccessError(filesQuery.error);
  const hasFileData = hasCollectionData && !!filesQuery.data && !fileAccessDenied;
  const [params, setParams] = useSearchParams();
  const collectionId = params.get('collectionId');
  const heading = useRef(null);
  const collectionRequest = useDialogRequest('new-collection');
  const { requestFileDeletion, deleteDialog } = useKnowledgeFileDeletion({ uid: user?.uid, account, heading });
  const [search, setSearch] = useState('');
  const [collectionView, setCollectionView] = useState('grid');
  const listView = collectionView === 'list';
  const [announcement, setAnnouncement] = useState('');

  const {
    collectionLocked, deletionAction: collectionDeletionAction, deleteDialog: collectionDeleteDialog,
  } = useKnowledgeCollectionDeletion({
    uid: user?.uid, account, collections, collectionId, enabled: hasCollectionData, canManageCollections, heading, setParams,
  });
  const uploadCollections = collections.filter(({ id }) => !collectionLocked(id));
  const visibleGroups = new Set(collections.map(({ id }) => id));
  const files = hasFileData ? filesQuery.data
    .filter((file) => visibleGroups.has(file.groupId))
    .map((file) => file.canDelete && collectionLocked(file.groupId) ? { ...file, canDelete: false } : file) : [];
  const indexingFor = useKnowledgeFileIndexing({
    uid: user?.uid,
    accountId: account.id,
    files: files.filter((file) => !collectionLocked(file.groupId)),
    canManage: ['OWNER', 'ADMIN', 'MEMBER'].includes(account.role),
  });
  // Approving files for public website visitors needs workspace update rights on Spring.
  const publicationFor = useKnowledgeFilePublication({
    uid: user?.uid,
    accountId: account.id,
    canManage: canManageCollections,
  });
  const fileCounts = new Map();
  for (const file of files) fileCounts.set(file.groupId, (fileCounts.get(file.groupId) || 0) + 1);

  const query = search.trim().toLowerCase();
  const filtered = collections.filter((collection) => `${collection.name} ${collection.description}`.toLowerCase().includes(query));
  const collectionPath = (id) => {
    const next = new URLSearchParams(params);
    if (id === null) next.delete('collectionId');
    else next.set('collectionId', id);
    return `/v2/enterprise-home/knowledge-base?${next}`;
  };
  useEffect(() => { if (collectionId === null) heading.current?.focus(); }, [collectionId]);

  const updateCachedList = async (update, message) => {
    // A list request started before the save may contain older values.
    await client.cancelQueries({ queryKey: options.queryKey, exact: true });
    // Keep the renamed card mounted and update the trigger before the dialog restores focus.
    flushSync(() => {
      setSearch('');
      setAnnouncement(message);
      client.setQueryData(options.queryKey, (previous) => previous && update(previous));
    });
  };

  const createCollection = async ({ name, description }) => {
    const created = await createKnowledgeGroup({ accountId: account.id, name, description });
    await updateCachedList(
      (previous) => [created, ...previous.filter((item) => item.id !== created.id)],
      `“${created.name}” created.`,
    );
  };

  const saveCollection = async (groupId, changes) => {
    const updated = await updateKnowledgeGroup({ accountId: account.id, groupId, ...changes });
    await updateCachedList(
      (previous) => previous.map((item) => item.id === groupId ? updated : item),
      `“${updated.name}” updated.`,
    );
  };

  const uploadFile = async ({ file, groupId, signal }) => {
    try {
      const saved = await uploadAccountFile({ accountId: account.id, file, groupId, signal });
      if (!saved.id || saved.groupId !== groupId) {
        throw new Error('The server could not confirm which collection received this file.');
      }
      await client.cancelQueries({ queryKey: fileOptions.queryKey, exact: true });
      client.setQueryData(fileOptions.queryKey, (previous) => previous && [
        saved, ...previous.filter(({ id }) => id !== saved.id),
      ]);
      if (!client.getQueryData(fileOptions.queryKey)) {
        void client.invalidateQueries({ queryKey: fileOptions.queryKey, exact: true });
      }
    } catch (error) {
      void client.invalidateQueries({ queryKey: fileOptions.queryKey, exact: true });
      throw error;
    }
  };

  const collectionLoading = <SkeletonCardGrid label="Loading collections…" className={listView ? 'sm:grid-cols-1 xl:grid-cols-1' : ''} />;
  const collectionError = collectionsQuery.isError && (
    <Card className="p-5">
      <p role="alert" className="text-destructive">{hasCollectionData
        ? 'Unable to refresh collections. Showing the last loaded list.'
        : 'Unable to load collections. Please try again.'}</p>
      <Button variant="outline" className="mt-3" disabled={collectionsQuery.isFetching} onClick={() => void collectionsQuery.refetch()}>Retry collections</Button>
    </Card>
  );
  const collectionState = !hasCollectionData && (collectionsQuery.isPending ? collectionLoading : collectionError);
  const refreshNotice = hasCollectionData && collectionError;
  const fileError = filesQuery.isError && (
    <Card className="mb-5 p-5">
      <p role="alert" className="text-destructive">{hasFileData
        ? 'Unable to refresh documents. Showing the last loaded list.'
        : 'Unable to load documents. Please try again.'}</p>
      <Button variant="outline" className="mt-3" disabled={filesQuery.isFetching} onClick={() => void filesQuery.refetch()}>Retry documents</Button>
    </Card>
  );
  const fileState = filesQuery.isPending
    ? <LoadingRegion label="Loading documents…" className="mb-5 grid gap-4 sm:grid-cols-3">{[0, 1, 2].map((item) => <Card key={item} className="p-5"><Skeleton className="h-3.5 w-24" /><Skeleton className="mt-3 h-7 w-12" /></Card>)}</LoadingRegion>
    : fileError;

  if (collectionId !== null) {
    const collection = collections.find((item) => item.id === collectionId);
    if (collectionState || (!collection && collectionsQuery.isFetching)) {
      return <PageContent>{collectionState || collectionLoading}</PageContent>;
    }
    return <>
      {refreshNotice && <PageContent className="pb-0 md:pb-0">{refreshNotice}</PageContent>}
      <KnowledgeCollectionDetail key={collectionId} collection={collection}
        workspaceFiles={files} hasFileData={hasFileData} fileState={fileState}
        collectionPath={collectionPath} account={account} collections={collections} heading={heading}
        deletionAction={collection && collectionDeletionAction(collection, true)} indexingFor={indexingFor}
        publicationFor={publicationFor} onDeleteFile={requestFileDeletion}
        onUploadFile={fileAccessDenied || collectionLocked(collectionId) ? undefined : uploadFile}
        onSaveCollection={canManageCollections && !collectionLocked(collectionId) ? saveCollection : undefined} />
      {deleteDialog}
      {collectionDeleteDialog}
    </>;
  }

  return (
    <PageContent>
      <PageTitle headingRef={heading} title="Knowledge Base"
        description={`Organize source documents into collections for your team’s knowledge.\n${account.name}`}
        actions={<>
          {canManageCollections && <CreateCollectionDialog collections={collections} onCreate={createCollection} disabled={!hasCollectionData} triggerVariant="outline" request={collectionRequest} />}
          {!fileAccessDenied && <KnowledgeUploadDialog collections={uploadCollections} onUploadFile={uploadFile} />}
        </>} />

      <p role="status" className="sr-only">{announcement}</p>

      {hasCollectionData && <>{fileState}{hasFileData && <KnowledgeFileSummary files={files} />}</>}

      <section aria-labelledby="knowledge-collections-heading">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 id="knowledge-collections-heading" className="text-section text-foreground">Collections <span className="ml-1 text-control font-normal text-muted-foreground">({collections.length})</span></h2>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <div className="relative min-w-0 flex-1 sm:w-[245px] sm:flex-none">
              <Search aria-hidden="true" className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input type="search" aria-label="Search collections" placeholder="Search collections…" value={search} onChange={(event) => setSearch(event.target.value)} className="pl-8" />
            </div>
            <div role="group" aria-label="Collection view" className="flex gap-1">
              {[['list', 'List view', List], ['grid', 'Grid view', LayoutGrid]].map(([value, label, Icon]) => (
                <button key={value} type="button" aria-label={label} title={label} aria-pressed={collectionView === value} onClick={() => setCollectionView(value)}
                  className={pillTabClass(collectionView === value)}><Icon aria-hidden="true" className="h-4 w-4" /></button>
              ))}
            </div>
          </div>
        </div>

        {refreshNotice && <div className="mb-5">{refreshNotice}</div>}
        {collectionState || (filtered.length ? <div className={listView ? 'grid grid-cols-1 gap-3' : 'grid gap-3 sm:grid-cols-2 xl:grid-cols-3'}>
          {filtered.map((collection) => (
            <KnowledgeCollectionCard key={collection.id} collection={collection} listView={listView} path={collectionPath(collection.id)}
              documentCount={hasFileData ? fileCounts.get(collection.id) || 0 : null}>
              {(canManageCollections || collectionLocked(collection.id)) && <>
                {canManageCollections && !collectionLocked(collection.id) && <CreateCollectionDialog collections={collections} collection={collection} onSave={saveCollection} />}
                {collectionDeletionAction(collection)}
              </>}
            </KnowledgeCollectionCard>
          ))}
        </div> : collections.length > 0 && <Card className="flex flex-col items-center px-5 py-14 text-center">
          <Search aria-hidden="true" className="mb-3 h-6 w-6 text-muted-foreground" />
          <h3 className="text-section">No collections found</h3>
          <p className="mt-1 text-control text-muted-foreground">Try another name or description.</p>
          <Button type="button" variant="outline" className="mt-5" onClick={() => setSearch('')}>Clear search</Button>
        </Card>)}
        <Card as="section" hidden={!!collectionState || collections.length > 0} aria-labelledby="empty-collections-heading" className="px-5 py-14 text-center">
          <FolderOpen aria-hidden="true" className="mx-auto mb-3 h-6 w-6 text-muted-foreground" />
          <h3 id="empty-collections-heading" className="text-section">No collections yet</h3>
          {canManageCollections && <>
            <p className="mt-1 text-control text-muted-foreground">Create a collection to start organizing your documents.</p>
            <div className="mt-5">
              <CreateCollectionDialog collections={collections} onCreate={createCollection} triggerLabel="Create your first collection"
                onCloseAutoFocus={(event) => {
                  if (!collections.length) return;
                  event.preventDefault();
                  heading.current?.focus();
                }} />
            </div>
          </>}
        </Card>
      </section>
      {hasFileData && <KnowledgeFilesPreview accountId={account.id} files={files} collections={collections}
        indexingFor={indexingFor} publicationFor={publicationFor} onDeleteFile={requestFileDeletion} />}
      {deleteDialog}
      {collectionDeleteDialog}
    </PageContent>
  );
}

export default function KnowledgeBase() {
  const { user } = useAuth();
  const workspace = useWorkspace();
  if (workspace.loading) return <PageContent><Skeleton className="h-7 w-52" /><Skeleton className="mb-8 mt-3 h-4 w-96 max-w-full" /><SkeletonCardGrid label="Loading knowledge base…" /></PageContent>;
  if (workspace.error) return null; // The shared shell provides the access error and retry.
  if (workspace.account?.type !== 'ENTERPRISE') return <Navigate to="/v2/chooseWorkspace" replace />;
  return <KnowledgeBaseWorkspace key={`${user?.uid}:${workspace.account.id}`} account={workspace.account} />;
}
