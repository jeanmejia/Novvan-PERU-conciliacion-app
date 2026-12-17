import { useEffect, useRef, type ReactNode } from 'react';

interface Props {
  titulo: string;
  /** Short line under the title. */
  subtitulo?: string;
  onClose: () => void;
  /** Wider window for tables (the upload history). */
  ancho?: boolean;
  children: ReactNode;
}

/**
 * Window over the page, on the native <dialog>: the browser keeps the focus inside,
 * closes it with Esc and dims the page. A click on the dimmed area closes it too.
 */
export function Modal({ titulo, subtitulo, onClose, ancho, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);

  // No close() on cleanup: removing the element already closes it, and calling close() would fire
  // onClose, which in development (StrictMode mounts twice) would shut the window right after opening it
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby="modal-titulo"
      onClose={onClose}
      // The dialog box itself fills the window: a click whose target is the <dialog> fell on the backdrop
      onClick={(e) => e.target === e.currentTarget && onClose()}
      className={`w-full rounded-lg p-0 shadow-xl backdrop:bg-slate-900/40 ${ancho ? 'max-w-5xl' : 'max-w-2xl'}`}
    >
      <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-3">
        <div>
          <h2 id="modal-titulo" className="text-base font-semibold">
            {titulo}
          </h2>
          {subtitulo && <p className="text-sm text-slate-600">{subtitulo}</p>}
        </div>
        <button
          type="button"
          aria-label="Cerrar"
          onClick={onClose}
          className="rounded px-2 py-0.5 text-lg leading-none text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sem"
        >
          ✕
        </button>
      </div>
      <div className="max-h-[75vh] overflow-y-auto px-5 py-4">{children}</div>
    </dialog>
  );
}
