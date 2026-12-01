import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, ChevronDown, ChevronRight, FileText, Folder, FolderOpen } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { KnowledgeDocumentPreviewDialog } from '@/components/knowledge/KnowledgeDocumentDialog';

const interactiveClass = 'rounded-md hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring';

function CollectionFolder({ collection, current, files, hasFileData, path, onPreview }) {
  const [expanded, setExpanded] = useState(current);
  const filesId = useId();
  const Chevron = expanded ? ChevronDown : ChevronRight;
  const FolderIcon = expanded ? FolderOpen : Folder;

  return <li>
    <div className={`flex items-stretch rounded-md ${current ? 'bg-primary/10 text-primary' : ''}`}>
      <button type="button" aria-expanded={expanded} aria-controls={filesId} aria-current={current ? 'page' : undefined}
        className={`${interactiveClass} flex min-h-10 min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left text-sm font-medium`}
        onClick={() => setExpanded(!expanded)}>
        <Chevron aria-hidden="true" className="h-4 w-4 shrink-0" />
        <FolderIcon aria-hidden="true" className="h-4 w-4 shrink-0" />
        <span className="min-w-0 [overflow-wrap:anywhere]">{collection.name}</span>
      </button>
      {!current && <Link to={path} aria-label={`Open ${collection.name}`} title={`Open ${collection.name}`}
        className={`${interactiveClass} flex w-10 shrink-0 items-center justify-center text-muted-foreground`}>
        <ArrowUpRight aria-hidden="true" className="h-4 w-4" />
      </Link>}
    </div>
    <ul id={filesId} role="list" hidden={!expanded} aria-label={`Files in ${collection.name}`} className="ml-4 border-l border-border pl-2">
      {expanded && (files.length ? files.map((file) => <li key={file.id}>
        <button type="button" aria-haspopup="dialog" className={`${interactiveClass} flex min-h-9 w-full items-center gap-2 px-2 py-1.5 text-left text-sm`}
          onClick={() => onPreview(file.id)}>
          <FileText aria-hidden="true" className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span className="min-w-0 [overflow-wrap:anywhere]">{file.name}</span>
        </button>
      </li>) : <li className="px-2 py-2 text-sm text-muted-foreground">{hasFileData ? 'No files in this collection' : 'Documents unavailable'}</li>)}
    </ul>
  </li>;
}

export default function KnowledgeCollectionSwitcher({ accountId, collection, collections, files, hasFileData, collectionPath, indexingFor, onDeleteFile }) {
  const [openMode, setOpenMode] = useState(null);
  const [previewFileId, setPreviewFileId] = useState(null);
  const root = useRef(null);
  const trigger = useRef(null);
  const panel = useRef(null);
  const panelId = useId();
  const isOpen = openMode !== null;
  const previewFile = files.find((file) => file.id === previewFileId);
  const previewCollection = collections.find((item) => item.id === previewFile?.groupId);
  const orderedCollections = [collection, ...collections.filter((item) => item.id !== collection.id)];
  const filesByCollection = useMemo(() => {
    const groups = new Map();
    for (const file of files) {
      if (!groups.has(file.groupId)) groups.set(file.groupId, []);
      groups.get(file.groupId).push(file);
    }
    return groups;
  }, [files]);

  const preview = (fileId) => {
    setOpenMode(null);
    setPreviewFileId(fileId);
  };

  useEffect(() => {
    if (!isOpen) return;

    const dismissOutside = (event) => {
      if (!root.current?.contains(event.target)) setOpenMode(null);
    };

    const dismissOnEscape = (event) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (root.current?.contains(document.activeElement)) trigger.current?.focus();
      setOpenMode(null);
    };

    document.addEventListener('pointerdown', dismissOutside);
    document.addEventListener('keydown', dismissOnEscape);
    return () => {
      document.removeEventListener('pointerdown', dismissOutside);
      document.removeEventListener('keydown', dismissOnEscape);
    };
  }, [isOpen]);

  return <>
    <div ref={root} className="relative inline-flex"
      onPointerLeave={(event) => {
        if (event.pointerType === 'mouse' && openMode === 'hover' && !panel.current?.contains(document.activeElement)) setOpenMode(null);
      }}
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpenMode(null);
      }}>
      <Button ref={trigger} type="button" variant="ghost" aria-label="Browse collection files and switch collections"
        aria-expanded={isOpen} aria-controls={panelId}
        className="h-11 gap-1.5 rounded-xl bg-primary/10 px-3 text-primary hover:bg-primary/20 hover:text-primary aria-expanded:bg-primary/20"
        onPointerEnter={(event) => {
          if (event.pointerType === 'mouse') setOpenMode((mode) => mode ?? 'hover');
        }}
        onClick={() => setOpenMode((mode) => mode === 'toggle' ? null : 'toggle')}>
        <FolderOpen aria-hidden="true" className="h-5 w-5" />
        <ChevronDown aria-hidden="true" className="h-3.5 w-3.5" />
      </Button>
      <div hidden={!isOpen} className="absolute left-0 top-full z-20 w-80 max-w-[calc(100vw-2.5rem)] pt-1">
        <section ref={panel} id={panelId} aria-label="Collection shortcuts" className="max-h-[min(23rem,55dvh)] overflow-y-auto overscroll-contain rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-lg">
          <ul role="list" aria-label="Collections" className="space-y-0.5">
            {orderedCollections.map((item) => <CollectionFolder key={item.id} collection={item} current={item.id === collection.id}
              files={filesByCollection.get(item.id) || []} hasFileData={hasFileData} path={collectionPath(item.id)} onPreview={preview} />)}
          </ul>
        </section>
      </div>
    </div>
    {previewFile && previewCollection && <KnowledgeDocumentPreviewDialog accountId={accountId} file={previewFile}
      collection={previewCollection} indexing={indexingFor(previewFile)} onDeleteFile={onDeleteFile} open
      onOpenChange={(open) => { if (!open) setPreviewFileId(null); }}
      onCloseAutoFocus={(event) => { event.preventDefault(); trigger.current?.focus(); }} />}
  </>;
}
