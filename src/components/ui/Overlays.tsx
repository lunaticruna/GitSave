import { Check, Info, AlertTriangle } from 'lucide-react';
import { useGame } from '@/store/game';
import { AnimatePresence, motion } from 'motion/react';

export function Toasts() {
  const toasts = useGame((s) => s.ui.toasts);
  return (
    <div className="pointer-events-none fixed bottom-32 right-[360px] z-[60] flex w-[min(360px,90vw)] flex-col gap-2 max-[1100px]:right-4" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => (
          <motion.div key={t.id} role="status" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className={`callout pointer-events-none shadow-md ${t.tone === 'ok' ? 'callout-ok' : t.tone === 'warn' ? 'callout-warn' : 'callout-info'}`}>
            <span className="flex items-start gap-2">
              <span className="mt-0.5">{t.tone === 'ok' ? <Check size={14} /> : t.tone === 'warn' ? <AlertTriangle size={14} /> : <Info size={14} />}</span>
              <span>{t.text}</span>
            </span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}

export function ConfirmDialog() {
  const dialog = useGame((s) => s.ui.dialog);
  const close = useGame((s) => s.closeDialog);
  if (!dialog) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-ink/30 p-4" role="dialog" aria-modal="true" aria-labelledby="dlg-title" onClick={close}>
      <div className="card w-full max-w-md shadow-xl" onClick={(e) => e.stopPropagation()}>
        <h3 id="dlg-title" className="mb-2 text-[15px] font-semibold">
          {dialog.title}
        </h3>
        <p className="text-[13px] text-ink-2">{dialog.body}</p>
        {dialog.impact && (
          <div className="mt-2 rounded-md bg-paper-2 p-2 text-[12px]">
            <div className="mb-1 font-semibold text-ink-2">影响范围：</div>
            <ul className="list-disc pl-4">
              {dialog.impact.map((x) => (
                <li key={x}>{x}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className="btn" onClick={close}>
            取消
          </button>
          <button
            type="button"
            className={`btn ${dialog.danger ? 'btn-danger' : 'btn-primary'}`}
            onClick={() => {
              close();
              dialog.onConfirm();
            }}
          >
            {dialog.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
