import React from 'react';
import { Eye, Globe, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';

const iconClass = 'mr-2 h-4 w-4 text-muted-foreground';

/** The "..." menu of a book. Publishing is offered to the book's owner only. */
const BookCardMenu = ({ bookId, isOwner, published, movieLabel, movieIcon: MovieIcon, onView, onEdit, onMovie, onPublish, onDelete }) => (
  <DropdownMenu>
    <DropdownMenuTrigger asChild>
      <Button data-testid={`book-card-menu-${bookId}`} aria-label="Book actions" variant="ghost" size="icon" className="-mt-1 h-8 w-8 shrink-0 text-muted-foreground">
        <MoreHorizontal className="h-4 w-4" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-44">
      <DropdownMenuItem onClick={onView}><Eye className={iconClass} /><span>View</span></DropdownMenuItem>
      <DropdownMenuItem onClick={onEdit}><Pencil className={iconClass} /><span>Edit</span></DropdownMenuItem>
      <DropdownMenuItem data-testid="book-card-movie-menu-item" onClick={onMovie}><MovieIcon className={iconClass} /><span>{movieLabel}</span></DropdownMenuItem>
      {isOwner && (
        <DropdownMenuItem data-testid="book-card-publish" onClick={onPublish}><Globe className={iconClass} /><span>{published ? 'Published' : 'Publish'}</span></DropdownMenuItem>
      )}
      <DropdownMenuItem data-testid="book-card-delete" className="book-delete-item text-destructive focus:text-destructive" onClick={onDelete}>
        <Trash2 className="mr-2 h-4 w-4" /><span>Delete</span>
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
);

export default BookCardMenu;
