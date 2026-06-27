import React from 'react';
import { cn } from '../../utils/cn';

export const Dialog = React.forwardRef(({ open, onOpenChange, children, className, ...props }, ref) => {
  const dialogRef = React.useRef(null);

  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      dialog.showModal();
    } else {
      dialog.close();
    }
  }, [open]);

  const handleClose = (e) => {
    if (e.target === dialogRef.current) {
      onOpenChange(false);
    }
  };

  return (
    <dialog
      ref={(node) => {
        dialogRef.current = node;
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      }}
      onCancel={() => onOpenChange(false)}
      onClick={handleClose}
      className={cn(
        "backdrop:bg-surface-base/80 backdrop:backdrop-blur-sm",
        "bg-surface-elevated text-text-primary border border-border-default rounded-16 shadow-4 p-0 m-auto max-w-lg w-full",
        "open:animate-in open:fade-in-0 open:zoom-in-[0.98] duration-slow ease-entrance",
        className
      )}
      {...props}
    >
      <div className="flex flex-col w-full" onClick={(e) => e.stopPropagation()}>{children}</div>
    </dialog>
  );
});
Dialog.displayName = "Dialog";

export const DialogHeader = ({ className, ...props }) => (
  <div className={cn("flex flex-col space-y-1.5 p-6 border-b border-border-subtle", className)} {...props} />
);

export const DialogContent = ({ className, ...props }) => (
  <div className={cn("p-6", className)} {...props} />
);

export const DialogFooter = ({ className, ...props }) => (
  <div className={cn("flex items-center justify-end p-6 border-t border-border-subtle gap-2", className)} {...props} />
);
