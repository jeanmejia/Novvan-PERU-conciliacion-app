import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

interface Accion {
  label: string;
  onClick: () => void;
}
interface Aviso {
  id: number;
  texto: string;
  accion?: Accion;
}

const DURACION = 5000; // ms; longer when the message has a button, so there is time to use it
const DURACION_CON_ACCION = 9000;

const ToastContext = createContext<(texto: string, accion?: Accion) => void>(() => {});

/** Short confirmation messages that go away on their own (errors stay inline: they need attention). */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const siguiente = useRef(0);

  const cerrar = useCallback((id: number) => setAvisos((a) => a.filter((x) => x.id !== id)), []);
  const mostrar = useCallback(
    (texto: string, accion?: Accion) => {
      const id = ++siguiente.current;
      setAvisos((a) => [...a, { id, texto, accion }]);
      setTimeout(() => cerrar(id), accion ? DURACION_CON_ACCION : DURACION);
    },
    [cerrar],
  );

  return (
    <ToastContext.Provider value={mostrar}>
      {children}
      <div role="status" aria-live="polite" className="pointer-events-none fixed bottom-4 right-4 z-50 flex w-96 max-w-[calc(100vw-2rem)] flex-col gap-2">
        {avisos.map((a) => (
          <div
            key={a.id}
            className="pointer-events-auto flex items-start gap-3 rounded border border-green-300 bg-green-50 px-4 py-3 text-sm text-green-900 shadow-lg"
          >
            <span aria-hidden="true">✓</span>
            <span className="flex-1">{a.texto}</span>
            {a.accion && (
              <button
                type="button"
                onClick={() => {
                  a.accion!.onClick();
                  cerrar(a.id);
                }}
                className="whitespace-nowrap font-semibold underline hover:text-green-700"
              >
                {a.accion.label}
              </button>
            )}
            <button type="button" aria-label="Cerrar aviso" onClick={() => cerrar(a.id)} className="text-green-700 hover:text-green-900">
              ✕
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

/** `toast(texto, accion?)` shows a short confirmation. */
export const useToast = () => useContext(ToastContext);
