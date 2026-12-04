'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';

interface ModalDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  lightDismiss?: boolean;
  children: ReactNode;
}

/**
 * Accessible native <dialog> wrapper opened with showModal().
 * Browser provides inert background, focus containment, Esc dismissal, and focus return.
 */
export function ModalDialog({
  open,
  onClose,
  title,
  lightDismiss = false,
  children
}: ModalDialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const isOutside = (e: React.PointerEvent<HTMLDialogElement>, dialog: HTMLDialogElement) => {
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      {...(lightDismiss ? { closedby: 'any' } : {})}
      onClose={(e) => {
        e.currentTarget.returnValue = '';
        onClose();
      }}
      onPointerDown={(e) => {
        if (lightDismiss && ref.current) {
          pressedOutsideRef.current = isOutside(e, ref.current);
        }
      }}
      onPointerUp={(e) => {
        if (lightDismiss && ref.current && pressedOutsideRef.current && isOutside(e, ref.current)) {
          ref.current.close();
        }
        pressedOutsideRef.current = false;
      }}
      className="m-auto w-[min(92vw,32rem)] rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 text-slate-900 dark:text-slate-100 shadow-2xl backdrop:bg-slate-950/60 backdrop:backdrop-blur-sm"
    >
      <div className="flex items-start justify-between gap-4 mb-4">
        <h1 id={titleId} className="text-lg font-semibold leading-snug">
          {title}
        </h1>
        <button
          type="button"
          aria-label="Close dialog"
          onClick={() => ref.current?.close()}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
      {children}
    </dialog>
  );
}
