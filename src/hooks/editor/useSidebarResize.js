import { useEffect, useRef, useState } from 'react';

export const isPhoneScreen = () => window.matchMedia('(max-width: 767px)').matches;

export const useSidebarResize = () => {
  const [open, setOpen] = useState(() => !isPhoneScreen());
  const [width, setWidth] = useState(272);
  const [isResizing, setIsResizing] = useState(false);
  const leftEdge = useRef(0);

  const startResizing = (panelLeft) => {
    leftEdge.current = panelLeft;
    setIsResizing(true);
  };

  useEffect(() => {
    const handleMouseMove = (e) => {
      if (!isResizing) return;
      const newWidth = e.clientX - leftEdge.current;
      setWidth(Math.max(200, Math.min(480, newWidth)));
    };
    const handleMouseUp = () => setIsResizing(false);

    if (isResizing) {
      document.addEventListener('mousemove', handleMouseMove);
      document.addEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = 'ew-resize';
      document.body.style.userSelect = 'none';
    } else {
      document.body.style.cursor = 'default';
      document.body.style.userSelect = 'auto';
    }
    return () => {
      document.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mouseup', handleMouseUp);
      document.body.style.cursor = 'default';
      document.body.style.userSelect = 'auto';
    };
  }, [isResizing]);

  return { open, setOpen, width, isResizing, startResizing };
};
