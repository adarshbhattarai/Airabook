import React from 'react';
import { UploadCloud } from 'lucide-react';

export default function UploadProgress({
  uploads,
}) {
  if (Object.keys(uploads).length === 0) return null;
  return (
    <div className="mb-4 p-3 writing-page-attachments">
      <div className="flex items-center gap-2 text-sm text-foreground mb-2">
        <UploadCloud className="h-4 w-4 animate-pulse" />
        <span className="font-medium">Uploading...</span>
      </div>
      <div className="space-y-2">
        {Object.entries(uploads).map(([name, progress]) => (
          <div key={name} className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground truncate max-w-[150px]">{name}</span>
            <div className="flex-1 bg-muted rounded-full h-1.5">
              <div
                className="bg-foreground h-1.5 rounded-full transition-all duration-300"
                style={{ width: `${progress}%` }}
              />
            </div>
            <span className="text-xs text-muted-foreground">{Math.round(progress)}%</span>
          </div>
        ))}
      </div>
    </div>
  );
}
