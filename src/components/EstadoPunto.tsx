import { semNumber } from '../lib/utils';
import type { ISODate } from '../types';
import type { Estado } from './Abonos';

/** Color plus a symbol, so the state does not depend on telling the colors apart. Same colors as the DIFERENCIA indicator. */
const PUNTO: Record<Estado, { color: string; simbolo: string; texto: string }> = {
  ok: { color: 'bg-green-600', simbolo: '✓', texto: 'Cuadra' },
  diferencia: { color: 'bg-red-600', simbolo: '✕', texto: 'Falta abonar' },
  demas: { color: 'bg-sem', simbolo: '▲', texto: 'Se abonó de más' },
  pendiente: { color: 'bg-amber-500', simbolo: '!', texto: 'Sin abonos subidos' },
  curso: { color: 'bg-slate-400', simbolo: '…', texto: 'Semana en curso' },
};

/** State of a week as a small badge (next to a tab label or a week of the table); the text is for screen readers and the tooltip. */
export function Punto({ estado, monday }: { estado?: Estado; monday: ISODate }) {
  if (!estado) return null;
  const { color, simbolo, texto } = PUNTO[estado];
  const label = `SEM ${semNumber(monday)}: ${texto}`;
  return (
    <span title={label} className="ml-2 inline-flex align-middle">
      <span
        aria-hidden="true"
        className={`inline-flex h-4 w-4 items-center justify-center rounded-full text-[10px] font-bold leading-none text-white ${color}`}
      >
        {simbolo}
      </span>
      <span className="sr-only">({label})</span>
    </span>
  );
}
