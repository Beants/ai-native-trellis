import { create } from 'zustand';
import { useEffect } from 'react';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

const cn = (...c: (string | false | undefined)[]) => c.filter(Boolean).join(' ');

interface Toast {
  id: number;
  type: 'success' | 'error';
  message: string;
}

interface ToastStore {
  toasts: Toast[];
  add: (type: 'success' | 'error', message: string) => void;
  remove: (id: number) => void;
}

export const useToast = create<ToastStore>((set) => ({
  toasts: [],
  add: (type, message) => {
    const id = Date.now() + Math.random();
    set((s) => ({ toasts: [...s.toasts, { id, type, message }] }));
    setTimeout(() => {
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 3000);
  },
  remove: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

export function ToastContainer() {
  const { toasts, remove } = useToast();
  return (
    <div className="fixed bottom-6 right-6 z-50 space-y-2">
      {toasts.map((t) => (
        <div key={t.id}
          className={cn('flex items-center gap-2 rounded-lg px-4 py-2.5 text-sm shadow-lg border',
            t.type === 'success' ? 'bg-white dark:bg-neutral-800 border-neutral-200 dark:border-neutral-700' : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-800')}>
          {t.type === 'success' ? <CheckCircle2 className="w-4 h-4 text-green-500" /> : <AlertCircle className="w-4 h-4 text-red-500" />}
          <span className="text-neutral-700 dark:text-neutral-200">{t.message}</span>
          <button onClick={() => remove(t.id)} className="ml-2 text-neutral-400 hover:text-neutral-900 dark:hover:text-neutral-100"><X className="w-3.5 h-3.5" /></button>
        </div>
      ))}
    </div>
  );
}
