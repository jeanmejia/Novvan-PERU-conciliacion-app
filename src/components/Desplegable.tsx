import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

interface Props {
  /** Content of the button that opens the panel. */
  boton: ReactNode;
  /** Accessible name of the button when its content is not enough. */
  etiqueta?: string;
  /** Classes of the button. */
  className?: string;
  /** Side the panel lines up with. */
  alinear?: 'izquierda' | 'derecha';
  /** Panel content; `cerrar` closes it (after picking an option, for example). */
  children: (cerrar: () => void) => ReactNode;
}

/**
 * Button with a panel below it. Closes with Esc, a click outside or when the focus leaves it,
 * and gives the focus back to the button on Esc.
 */
export function Desplegable({ boton, etiqueta, className = '', alinear = 'derecha', children }: Props) {
  const [abierto, setAbierto] = useState(false);
  const caja = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: PointerEvent) => {
      if (!caja.current?.contains(e.target as Node)) setAbierto(false);
    };
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setAbierto(false);
        btn.current?.focus();
      }
    };
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', tecla);
    return () => {
      document.removeEventListener('pointerdown', fuera);
      document.removeEventListener('keydown', tecla);
    };
  }, [abierto]);

  return (
    <div
      ref={caja}
      className="relative"
      // Tabbing out of the panel closes it (a native <select> keeps the focus inside, so it does not)
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget as Node)) setAbierto(false);
      }}
    >
      <button
        ref={btn}
        type="button"
        aria-expanded={abierto}
        aria-controls={id}
        aria-label={etiqueta}
        onClick={() => setAbierto((a) => !a)}
        className={`focus-visible:outline focus-visible:outline-2 focus-visible:outline-sem ${className}`}
      >
        {boton}
      </button>
      {abierto && (
        <div
          id={id}
          className={`absolute top-full z-50 mt-2 min-w-full rounded-lg border border-slate-200 bg-white shadow-lg ${
            alinear === 'derecha' ? 'right-0' : 'left-0'
          }`}
        >
          {children(() => setAbierto(false))}
        </div>
      )}
    </div>
  );
}
