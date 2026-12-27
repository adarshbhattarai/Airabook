import React, { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { MoreVertical, Plus, Trash2 } from 'lucide-react';

const HoverDeleteMenu = ({ onDelete, onAddBelow, addDisabled = false, side = 'left', label = 'More options' }) => {
  const [isOpen, setIsOpen] = useState(false);
  const rootRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return;
    const onDocMouseDown = (e) => {
      if (!rootRef.current) return;
      if (!rootRef.current.contains(e.target)) setIsOpen(false);
    };
    document.addEventListener('mousedown', onDocMouseDown, true);
    return () => document.removeEventListener('mousedown', onDocMouseDown, true);
  }, [isOpen]);

  const handleDeleteClick = (e) => {
    e.stopPropagation();
    onDelete();
    setIsOpen(false);
  };

  return (
    <div ref={rootRef} className={`relative shrink-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100 max-md:opacity-100 ${isOpen ? 'opacity-100' : 'opacity-0'}`}>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="h-6 w-6"
        aria-label={label}
        aria-expanded={isOpen}
        onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
        onClick={(e) => {
          e.stopPropagation();
          setIsOpen((v) => !v);
        }}
      >
        <MoreVertical className="h-4 w-4" />
      </Button>

      {isOpen && (
        <div className={`absolute top-full mt-1 w-40 bg-popover rounded-menu shadow-appCard z-[9999] border ${side === 'right' ? 'right-0' : 'left-0'}`}>
          {onAddBelow && (
            <Button
              type="button"
              variant="ghost"
              className="w-full justify-start px-2"
              disabled={addDisabled}
              onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
              onClick={(e) => {
                e.stopPropagation();
                setIsOpen(false);
                onAddBelow();
              }}
            >
              <Plus className="h-4 w-4 mr-2" />
              Add page below
            </Button>
          )}
          <Button
            type="button"
            variant="ghost"
            className="w-full justify-start text-destructive hover:bg-destructive/10 hover:text-destructive px-2"
            onMouseDown={(e) => { e.preventDefault(); e.stopPropagation(); }}
            onClick={handleDeleteClick}
          >
            <Trash2 className="h-4 w-4 mr-2" />
            Delete
          </Button>
        </div>
      )}
    </div>
  );
};

export default HoverDeleteMenu;
