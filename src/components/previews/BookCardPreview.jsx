import React from 'react';
import BookCover from '@/components/books/BookCover';

/** How the new book will look among the books. Its color is a sample: the real one comes from the book's id. */
const BookCardPreview = ({ title, subtitle, coverImage }) => {
  const displayTitle = (title || '').trim() || 'Your new book';
  return (
    <div>
      <div className="w-[180px] max-w-full">
        <BookCover book={{ bookId: 'new-book', title: displayTitle, coverImage }} alt="Book cover" />
      </div>
      <p className="mt-3 break-words text-body font-semibold text-foreground">{displayTitle}</p>
      {subtitle && <p className="mt-0.5 line-clamp-2 break-words text-control text-muted-foreground">{subtitle}</p>}
    </div>
  );
};

export default BookCardPreview;
