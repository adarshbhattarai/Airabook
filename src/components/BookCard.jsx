import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { doc, collection, getDocs, writeBatch, updateDoc, getDoc } from 'firebase/firestore';
import { firestore } from '@/lib/firebase';
import { Loader2, Trash2, Eye, Pencil, MoreVertical, Clapperboard, Globe, Play } from 'lucide-react';
import MovieWatchDialog from '@/components/movies/MovieWatchDialog';
import { bookMovieAction } from '@/lib/bookMovie';
import { bookCoverPalette, editedLabel } from '@/lib/libraryBooks';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/use-toast';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useAuth } from '@/context/AuthContext';
import BookDeletePreview from '@/components/BookDeletePreview';
import PublishDialog from '@/components/publish/PublishDialog';
import { loadBookDeletionPreview } from '@/services/bookDeletionService';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu.jsx";

/**
 * Convert storage URL to emulator format if running in emulator mode
 */
const convertToEmulatorURL = (url) => {
    if (!url) return url;

    const useEmulator = import.meta.env.VITE_USE_EMULATOR === 'true';

    if (!useEmulator) {
        return url;
    }

    if (url.includes('127.0.0.1:9199') || url.includes('localhost:9199')) {
        return url;
    }

    if (url.includes('storage.googleapis.com')) {
        try {
            const urlObj = new URL(url);
            const pathParts = urlObj.pathname.split('/').filter(p => p);

            if (pathParts.length >= 1) {
                const bucket = pathParts[0];
                const storagePath = pathParts.slice(1).join('/');

                let emulatorBucket = bucket;
                if (bucket.endsWith('.appspot.com')) {
                    emulatorBucket = bucket.replace('.appspot.com', '.firebasestorage.app');
                }

                const encodedPath = encodeURIComponent(storagePath);
                const token = urlObj.searchParams.get('token') || 'emulator-token';
                return `http://127.0.0.1:9199/v0/b/${emulatorBucket}/o/${encodedPath}?alt=media&token=${token}`;
            }
        } catch (error) {
            console.error('Error converting URL to emulator format:', error, url);
            return url;
        }
    }

    return url;
};

/** One book in the library. `book` comes from `useLibraryBooks`. */
const BookCard = ({ book, onBookDeleted, movieSummary, movieSummaryLoading = false }) => {
    const [isDeleting, setIsDeleting] = useState(false);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [publishOpen, setPublishOpen] = useState(false);
    const [deletePreview, setDeletePreview] = useState(null);
    const [previewLoading, setPreviewLoading] = useState(false);
    const { toast } = useToast();
    const navigate = useNavigate();
    const { user } = useAuth();

    const [failedCover, setFailedCover] = useState(null);
    const { bookId, title } = book;
    const isOwner = Boolean(user?.uid) && book.ownerId === user.uid;
    const hasCover = book.coverImage && failedCover !== book.coverImage;
    const edited = editedLabel(book.updatedAt);
    const movie = bookMovieAction(bookId, movieSummary);
    const MovieIcon = movie.state === 'ready' ? Play : Clapperboard;
    const [watching, setWatching] = useState(false);
    const openMovie = () => (movie.state === 'ready' ? setWatching(true) : navigate(movie.href));

    // Show what will be deleted (album media, My files source) when the confirmation opens.
    useEffect(() => {
        if (!confirmOpen) return undefined;
        let cancelled = false;
        setPreviewLoading(true);
        loadBookDeletionPreview(bookId)
            .then((preview) => { if (!cancelled) setDeletePreview(preview); })
            .finally(() => { if (!cancelled) setPreviewLoading(false); });
        return () => { cancelled = true; };
    }, [confirmOpen, bookId]);

    const deleteBookAndSubCollections = async () => {
        setIsDeleting(true);
        setConfirmOpen(false);

        try {
            // Get all chapters for this book
            const chaptersRef = collection(firestore, 'books', bookId, 'chapters');
            const chaptersSnap = await getDocs(chaptersRef);

            const batch = writeBatch(firestore);
            const storagePathsToDelete = [];

            // Process each chapter
            for (const chapterDoc of chaptersSnap.docs) {
                const chapterId = chapterDoc.id;

                // Get all pages for this chapter
                const pagesRef = collection(firestore, 'books', bookId, 'chapters', chapterId, 'pages');
                const pagesSnap = await getDocs(pagesRef);

                // Process each page and collect media storage paths
                for (const pageDoc of pagesSnap.docs) {
                    const pageData = pageDoc.data();
                    if (pageData.media && pageData.media.length > 0) {
                        pageData.media.forEach(mediaItem => {
                            if (mediaItem.storagePath) {
                                storagePathsToDelete.push(mediaItem.storagePath);
                            }
                        });
                    }
                    // Add page to batch delete
                    batch.delete(pageDoc.ref);
                }

                // Add chapter to batch delete
                batch.delete(chapterDoc.ref);
            }

            // Delete the main book document
            const bookRef = doc(firestore, 'books', bookId);
            batch.delete(bookRef);

            // Commit all Firestore deletions
            await batch.commit();

            // Remove book from user's accessibleBookIds (keep albums/media intact)
            if (user) {
                try {
                    const userRef = doc(firestore, 'users', user.uid);
                    const userDoc = await getDoc(userRef);

                    if (userDoc.exists()) {
                        const userData = userDoc.data();
                        let accessibleBookIds = userData.accessibleBookIds || [];

                        // Remove book from accessibleBookIds (handle both old and new formats)
                        accessibleBookIds = accessibleBookIds.filter(item => {
                            if (typeof item === 'string') {
                                return item !== bookId;
                            }
                            return item.bookId !== bookId;
                        });

                        await updateDoc(userRef, {
                            accessibleBookIds,
                        });
                    }
                } catch (error) {
                    console.warn('Failed to update user document after book deletion:', error);
                    // Don't fail the whole operation if user update fails
                }
            }

            toast({
                title: 'Book Deleted',
                description: `"${title}" and all its content have been permanently deleted.`,
            });

            // Notify parent component to refresh the list
            if (onBookDeleted) {
                onBookDeleted(bookId);
            }

        } catch (error) {
            console.error('Error deleting book:', error);
            toast({
                title: 'Delete Error',
                description: 'Failed to delete the book. Please try again.',
                variant: 'destructive',
            });
        } finally {
            setIsDeleting(false);
        }
    };

    return (
        <>
            <article
                data-testid={`book-card-${bookId}`}
                className={`group relative flex h-full min-w-0 flex-col overflow-hidden rounded-2xl border border-app-gray-100 bg-white shadow-appSoft transition-shadow duration-300 hover:shadow-appCard matrix-surface ${isDeleting ? 'pointer-events-none opacity-50' : ''}`}
            >
                {/* Cover: movie badge top left, public badge top right */}
                <Link
                    to={`/book/${bookId}/view`}
                    aria-label={`Open ${title}`}
                    className={`relative block aspect-[4/5] overflow-hidden bg-gradient-to-tr ${bookCoverPalette(bookId)}`}
                >
                    {hasCover ? (
                        <img
                            loading="lazy"
                            src={convertToEmulatorURL(book.coverImage)}
                            alt=""
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                            onError={() => setFailedCover(book.coverImage)}
                        />
                    ) : (
                        <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center p-6 text-center font-serif text-2xl leading-snug text-white">
                            <span className="line-clamp-4 break-words">{title}</span>
                        </span>
                    )}
                    <span className="absolute inset-x-2.5 top-2.5 z-10 flex flex-wrap items-start gap-1.5">
                        {movie.badge && (
                            <span
                                data-testid={`book-card-movie-badge-${bookId}`}
                                data-movie-state={movie.state}
                                title={movie.detail}
                                className="inline-flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm backdrop-blur-sm"
                            >
                                {movie.state === 'in-progress'
                                    ? <Loader2 aria-hidden="true" className="h-3 w-3 animate-spin" />
                                    : <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${movie.state === 'ready' ? 'bg-emerald-400' : 'bg-amber-300'}`} />}
                                {movie.badge}
                            </span>
                        )}
                        {book.published && (
                            <span
                                data-testid={`book-card-public-badge-${bookId}`}
                                className="ml-auto rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-semibold text-white shadow-sm backdrop-blur-sm"
                            >
                                Public
                            </span>
                        )}
                    </span>
                </Link>

                <div className="flex flex-1 flex-col p-3 sm:p-4">
                    <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                            <h3 className="truncate text-sm font-semibold text-app-gray-900" title={title}>{title}</h3>
                            <p className="mt-0.5 min-h-4 text-xs text-app-gray-600">{edited}</p>
                        </div>

                        {/* Dropdown Menu for Actions */}
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button data-testid={`book-card-menu-${bookId}`} aria-label="Book actions" variant="ghost" size="icon" className="-mr-2 -mt-1 h-8 w-8 shrink-0">
                                    <MoreVertical className="h-4 w-4" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-44">
                                <DropdownMenuItem onClick={() => navigate(`/book/${bookId}/view`)} className="cursor-pointer">
                                    <Eye className="mr-2 h-4 w-4" />
                                    <span>View</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => navigate(`/book/${bookId}`)} className="cursor-pointer">
                                    <Pencil className="mr-2 h-4 w-4" />
                                    <span>Edit</span>
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    data-testid="book-card-movie-menu-item"
                                    onClick={openMovie}
                                    className="cursor-pointer"
                                >
                                    <MovieIcon className="mr-2 h-4 w-4" />
                                    <span>{movie.actionLabel}</span>
                                </DropdownMenuItem>
                                {isOwner && (
                                    <DropdownMenuItem
                                        data-testid="book-card-publish"
                                        onClick={() => setPublishOpen(true)}
                                        className="cursor-pointer"
                                    >
                                        <Globe className="mr-2 h-4 w-4" />
                                        <span>{book.published ? 'Published' : 'Publish'}</span>
                                    </DropdownMenuItem>
                                )}
                                <DropdownMenuItem
                                    data-testid="book-card-delete"
                                    className="book-delete-item text-red-600 focus:text-red-600 focus:bg-red-50 focus:font-medium cursor-pointer"
                                    onClick={() => setConfirmOpen(true)}
                                >
                                    <Trash2 className="mr-2 h-4 w-4" />
                                    <span>Delete</span>
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>

                    {/* Movie: status line and the one action that fits it */}
                    <div className="mt-auto space-y-2 pt-3" data-testid={`book-card-movie-${bookId}`}>
                        <p className="min-h-4 truncate text-xs text-app-gray-600" title={movie.detail}>
                            {movieSummaryLoading ? 'Checking movie…' : movie.status}
                        </p>
                        <Button
                            data-testid={`book-card-movie-action-${bookId}`}
                            variant={movie.state === 'ready' || movie.state === 'in-progress' ? 'outline' : 'appPrimary'}
                            onClick={openMovie}
                            className="h-9 w-full gap-1.5 rounded-lg px-2 text-xs"
                        >
                            <MovieIcon aria-hidden="true" className="h-3.5 w-3.5" />
                            {movie.actionLabel}
                        </Button>
                    </div>
                </div>

                {movie.state === 'ready' && (
                    <MovieWatchDialog bookId={bookId} bookTitle={title} movies={movie.movies} open={watching} onOpenChange={setWatching} />
                )}

                {/* Loading overlay for delete */}
                {isDeleting && (
                    <div className="absolute inset-0 bg-white/80 backdrop-blur-sm z-50 flex items-center justify-center">
                        <div className="flex items-center space-x-2">
                            <Loader2 className="h-5 w-5 animate-spin text-red-500" />
                            <span className="text-red-500 font-medium">Deleting...</span>
                        </div>
                    </div>
                )}
            </article>

            <PublishDialog bookId={bookId} open={publishOpen} onOpenChange={setPublishOpen} />

            {/* Confirmation Dialog */}
            <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
                <DialogContent data-testid="book-delete-dialog" className="w-full max-w-md p-6 bg-white rounded-2xl shadow-lg text-center">
                    <DialogHeader>
                        <DialogTitle className="text-2xl font-bold text-gray-800">Delete book?</DialogTitle>
                        <DialogDescription className="mt-2 text-gray-600">
                            "{title}" and everything made for it will be deleted. This can't be undone.
                        </DialogDescription>
                    </DialogHeader>
                    <BookDeletePreview preview={deletePreview} loading={previewLoading} />
                    <div className="mt-6 flex justify-center space-x-4">
                        <Button data-testid="book-delete-cancel" variant="outline" onClick={() => setConfirmOpen(false)}>Cancel</Button>
                        <Button data-testid="book-delete-confirm" variant="destructive" onClick={deleteBookAndSubCollections}>Delete book</Button>
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );
};

export default BookCard;
