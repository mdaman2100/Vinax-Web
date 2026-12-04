'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode
} from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastVariant = 'info' | 'success' | 'error';

interface ToastItem {
  id: number;
  message: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  pushToast: (message: string, variant?: ToastVariant) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [announcement, setAnnouncement] = useState('');
  const seqRef = useRef(0);
  const pausedIdsRef = useRef<Set<number>>(new Set());

  const dismiss = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((message: string, variant: ToastVariant = 'info') => {
    seqRef.current += 1;
    const id = seqRef.current;
    setToasts((prev) => [...prev.slice(-3), { id, message, variant }]);
    setAnnouncement(message);
    setTimeout(() => {
      if (!pausedIdsRef.current.has(id)) {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }
    }, variant === 'error' ? 7000 : 4500);
  }, []);

  useEffect(() => {
    if (!announcement) return;
    const id = setTimeout(() => setAnnouncement(''), 1500);
    return () => clearTimeout(id);
  }, [announcement]);

  return (
    <ToastContext.Provider value={{ pushToast }}>
      {children}
      {/* Centralized non-intrusive ARIA live region */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>
      <div
        role="region"
        aria-label="Notifications"
        className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)] pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            onMouseEnter={() => pausedIdsRef.current.add(t.id)}
            onMouseLeave={() => pausedIdsRef.current.delete(t.id)}
            onFocus={() => pausedIdsRef.current.add(t.id)}
            onBlur={() => pausedIdsRef.current.delete(t.id)}
            className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-3 shadow-lg text-sm backdrop-blur-md ${
              t.variant === 'error'
                ? 'bg-red-50/95 dark:bg-red-950/95 border-red-200 dark:border-red-800 text-red-900 dark:text-red-100'
                : t.variant === 'success'
                  ? 'bg-emerald-50/95 dark:bg-emerald-950/95 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-100'
                  : 'bg-white/95 dark:bg-slate-900/95 border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100'
            }`}
          >
            {t.variant === 'error' ? (
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5 text-red-600 dark:text-red-400" aria-hidden="true" />
            ) : t.variant === 'success' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <Info className="h-4 w-4 shrink-0 mt-0.5 text-indigo-600 dark:text-indigo-400" aria-hidden="true" />
            )}
            <p className="flex-1 leading-snug">{t.message}</p>
            <button
              type="button"
              aria-label="Close notification"
              onClick={() => dismiss(t.id)}
              className="rounded p-1 opacity-70 hover:opacity-100"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
