import React from 'react';
import { Check, FileSearch } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { composerButton, composerLabel } from '@/components/dashboard/composerButton';
import { cn } from '@/lib/utils';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

/** Chooses the knowledge collection Aira searches. `knowledge` is useKnowledgeCollection(). */
const CollectionPicker = ({ knowledge, disabled }) => {
  const { collectionsQuery, collections, selectedCollection, selectedCollectionId, setSelectedCollectionId } = knowledge;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          disabled={disabled}
          title="Choose which knowledge collection Aira searches"
          data-testid="dashboard-knowledge-collection"
          className={cn(composerButton, 'min-w-0 max-w-[200px]', selectedCollection && 'bg-selected text-foreground')}
        >
          <FileSearch aria-hidden="true" className="h-4 w-4 shrink-0" />
          <span className={cn('truncate', composerLabel)}>{selectedCollection ? selectedCollection.name : 'All collections'}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-64 max-h-64 overflow-y-auto">
        <DropdownMenuItem onClick={() => setSelectedCollectionId('')} className="cursor-pointer">
          <Check aria-hidden="true" className={`h-4 w-4 mr-2 ${selectedCollection ? 'invisible' : ''}`} />
          All collections
        </DropdownMenuItem>
        {collectionsQuery.isPending ? (
          <div className="px-2 py-3 text-sm text-muted-foreground text-center">Loading collections…</div>
        ) : collectionsQuery.isError ? (
          <div className="px-2 py-3 text-sm text-muted-foreground text-center">Couldn't load collections</div>
        ) : collections.length === 0 ? (
          <div className="px-2 py-3 text-sm text-muted-foreground text-center">No collections yet</div>
        ) : (
          collections.map((item) => (
            <DropdownMenuItem
              key={item.id}
              onClick={() => setSelectedCollectionId(item.id)}
              className="cursor-pointer"
            >
              <Check aria-hidden="true" className={`h-4 w-4 mr-2 shrink-0 ${item.id === selectedCollectionId ? '' : 'invisible'}`} />
              <span className="truncate">{item.name}</span>
            </DropdownMenuItem>
          ))
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default CollectionPicker;
