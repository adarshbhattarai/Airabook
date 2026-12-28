import React from 'react';
import { Image as ImageIcon, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { fieldHintClass, fieldLabelClass } from '@/components/create-book/fieldStyles';

const CoverField = ({ preview, onChange, onRemove }) => (
  <div>
    <p className={fieldLabelClass}>Cover Image (Optional)</p>
    <div className="mt-2 flex items-start gap-4">
      <div className="relative shrink-0">
        <div className="relative flex h-32 w-24 flex-col items-center justify-center overflow-hidden rounded-control border border-dashed border-input text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-within:ring-2 focus-within:ring-ring">
          {preview ? (
            <img src={preview} alt="Cover preview" className="h-full w-full object-cover" />
          ) : (
            <>
              <ImageIcon aria-hidden="true" className="mb-1.5 h-5 w-5" />
              <span className="text-small">Upload</span>
            </>
          )}
          <input
            type="file"
            accept="image/*"
            onChange={onChange}
            className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
            title={preview ? 'Change cover image' : 'Upload cover image'}
          />
        </div>
        {preview && (
          <Button type="button" variant="outline" size="icon" className="absolute right-1 top-1 h-6 w-6 rounded-full" onClick={onRemove} title="Remove image">
            <X aria-hidden="true" className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
      <div className={`space-y-1 pt-1 ${fieldHintClass}`}>
        <p>Add a personal touch with a cover photo.</p>
        <p>Recommended size: Portrait (3:4 ratio).</p>
      </div>
    </div>
  </div>
);

export default CoverField;
