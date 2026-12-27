import React from 'react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, dialogCardClass } from '@/components/ui/dialog';

export default function RewriteSuggestionDialog({
  open,
  onOpenChange,
  title,
  description,
  text,
  actions,
  disabled,
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={`${dialogCardClass} max-w-2xl`}>
        <DialogHeader className="mb-4">
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            {description}
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-card border border-border bg-muted p-4 text-control text-foreground max-h-[60vh] overflow-y-auto whitespace-pre-wrap">
          {text}
        </div>

        <div className="mt-4 flex flex-wrap justify-end gap-2">
          {actions.map(({ label, variant, onClick }) => (
            <Button key={label} variant={variant} onClick={onClick} disabled={disabled}>
              {label}
            </Button>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
