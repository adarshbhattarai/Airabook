import React, { useRef } from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Chooses, changes or removes an album cover. `onChange` gets the file and a preview of it, or two nulls. */
const CoverPicker = ({ preview, onChange }) => {
  const inputRef = useRef(null);

  const handleSelect = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    onChange(file, preview);
    const reader = new FileReader();
    reader.onloadend = () => onChange(file, reader.result);
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-2" role="group" aria-label="Cover image">
      <p className="text-control font-medium text-foreground">Cover Image</p>
      <button
        type="button"
        onClick={() => inputRef.current?.click()}
        className="group relative flex aspect-[3/4] w-32 items-center justify-center overflow-hidden rounded-lg border border-dashed border-input bg-muted text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        {preview ? (
          <>
            <img src={preview} alt="Cover preview" className="h-full w-full object-cover" />
            <span className="absolute inset-x-0 bottom-0 bg-black/70 py-1.5 text-center text-tiny font-medium" style={{ color: '#fff' }}>Change Cover</span>
          </>
        ) : (
          <span className="px-2 text-center text-small">
            <ImageIcon aria-hidden="true" className="mx-auto mb-2 h-6 w-6" strokeWidth={1.5} />
            Click to upload cover
          </span>
        )}
      </button>
      <input ref={inputRef} type="file" accept="image/*" aria-label="Cover image file" tabIndex={-1} className="hidden" onChange={handleSelect} />
      {preview && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="text-destructive hover:text-destructive [.theme-matrix_&]:!text-red-300"
          onClick={() => {
            onChange(null, null);
            if (inputRef.current) inputRef.current.value = '';
          }}
        >
          Remove cover
        </Button>
      )}
    </div>
  );
};

export default CoverPicker;
