import { fetchResumenAbonos } from '../api/abonos';
import { fetchResumen, ventaPorPestana } from '../api/resumen';
import { useWeekData } from '../hooks/useWeekData';
import { addDays, round2 } from '../lib/utils';
import type { ISODate } from '../types';
import { estadoSemana, peorEstado, sumar, type Estado, type PorEntidad } from './Abonos';

export type ClaveSemaforo = 'OB' | 'RED' | 'RVB' | 'RESUMEN';
const PESTANAS = ['OB', 'RED', 'RVB'] as const;

/**
 * State of each tab in one week, from the Resumen sales and abonos (the same figures the Resumen compares).
 * The Resumen light shows the most serious state of the three tabs. No lights while loading, on error or without sales.
 */
export function useSemaforo(monday: ISODate, refresh = 0) {
  const al = addDays(monday, 6);
  const ventas = useWeekData(fetchResumen, monday, al);
  const abonos = useWeekData(fetchResumenAbonos, monday, al, refresh);

  const estados: Partial<Record<ClaveSemaforo, Estado>> = {};
  const listo = !ventas.loading && !abonos.loading && !ventas.error && !abonos.error;
  const dias = ventas.data.flatMap((w) => w.days).filter((d) => d.fecha >= monday && d.fecha <= al);
  if (listo && dias.length) {
    const sistema: PorEntidad = {};
    dias.forEach((d) => Object.entries(ventaPorPestana(d)).forEach(([k, v]) => sumar(sistema, k, v)));
    const abonado: PorEntidad = {};
    abonos.data.filter((a) => a.monday === monday).forEach((a) => sumar(abonado, a.clave, a.importe));
    for (const t of PESTANAS) estados[t] = estadoSemana(monday, round2(sistema[t] ?? 0), t in abonado ? abonado[t] : null);
    estados.RESUMEN = peorEstado(PESTANAS.map((t) => estados[t]!));
  }

  return { estados };
}
