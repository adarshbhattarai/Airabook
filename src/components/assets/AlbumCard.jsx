import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Eye, Image as ImageIcon, MoreHorizontal, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { convertToEmulatorURL } from '@/lib/emulatorUrl';
import { mediaCountLabel } from '@/lib/albumMedia';

/** One album in the Asset Registry: its cover, name, media count and menu. */
const AlbumCard = ({ album, onDelete }) => {
  const navigate = useNavigate();
  const href = `/media/album/${album.id}`;
  const name = album.name || 'Untitled Asset';

  return (
    <article className="group relative flex min-w-0 flex-col overflow-hidden rounded-card border border-border bg-card transition-colors hover:border-input">
      <div className="relative aspect-square overflow-hidden bg-muted">
        <span className="absolute inset-0 flex items-center justify-center text-muted-foreground"><ImageIcon aria-hidden="true" className="h-8 w-8" strokeWidth={1.5} /></span>
        {album.coverImage && (
          <img
            src={convertToEmulatorURL(album.coverImage)}
            alt={album.name || 'Asset cover'}
            className="relative h-full w-full object-cover"
            onError={(e) => {
              console.error('Failed to load cover image:', album.coverImage);
              e.target.style.display = 'none';
            }}
          />
        )}
      </div>
      <div className="flex items-start justify-between gap-2 p-3">
        <div className="min-w-0">
          <h2 className="truncate text-body font-medium text-foreground" title={name}>
            {/* The link covers the whole card, below the menu. */}
            <Link to={href} className="outline-none after:absolute after:inset-0 after:z-[1] after:rounded-card focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-ring">{name}</Link>
          </h2>
          <p className="text-small text-muted-foreground">{mediaCountLabel(album.mediaCount)}</p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button aria-label={`Actions for ${name}`} variant="ghost" size="icon" className="relative z-[2] -mr-1 h-8 w-8 shrink-0 text-muted-foreground">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-36">
            <DropdownMenuItem onClick={() => navigate(href)}><Eye className="mr-2 h-4 w-4 text-muted-foreground" /><span>Open</span></DropdownMenuItem>
            <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={onDelete}><Trash2 className="mr-2 h-4 w-4" /><span>Delete</span></DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </article>
  );
};

export default AlbumCard;
