import { addDays, round2, weekStart } from '../lib/utils';
import type { ISODate } from '../types';
import { parseNumber, post, toISODate } from './common';

interface ResumenApiRow {
  SEM: string;
  FECHA: string; // "02/11/2026"
  DIA: string;
  VENTA_DE_PASAJE: string;
  VENTA_DE_RECARGAS: string;
  RED_DE_RECARGAS: string;
  RECARGAS_VIRTUALES: string;
  TOTAL_SISTEMA: string;
  ABONOS?: string; // no longer used: the Resumen compares abonos per week (getResumenAbonosByDate)
}

interface Amounts {
  pasaje: number;
  recargasOB: number;
  red: number;
  rv: number;
  total: number;
}
export interface ResumenDay extends Amounts {
  fecha: ISODate;
}
export interface ResumenWeek extends Amounts {
  sem: number;
  del: ISODate;
  al: ISODate;
  days: ResumenDay[];
}

const KEYS: (keyof Amounts)[] = ['pasaje', 'recargasOB', 'red', 'rv', 'total'];

/** The API returns one row per day; they are grouped into weeks (Monday to Sunday), keeping the days. */
export async function fetchResumen(from: ISODate, to: ISODate, signal?: AbortSignal): Promise<ResumenWeek[]> {
  const rows = await post<ResumenApiRow>('getResumenSemanalByDate', from, to, signal);

  const weeks = new Map<ISODate, ResumenWeek>();
  for (const r of rows) {
    const fecha = toISODate(r.FECHA);
    const monday = weekStart(fecha);
    const w = weeks.get(monday) ?? {
      sem: parseNumber(r.SEM), // week number as sent by the API
      del: monday,
      al: addDays(monday, 6),
      pasaje: 0, recargasOB: 0, red: 0, rv: 0, total: 0,
      days: [],
    };
    weeks.set(monday, w);

    const day: ResumenDay = {
      fecha,
      pasaje: parseNumber(r.VENTA_DE_PASAJE),
      recargasOB: parseNumber(r.VENTA_DE_RECARGAS),
      red: parseNumber(r.RED_DE_RECARGAS),
      rv: parseNumber(r.RECARGAS_VIRTUALES),
      total: parseNumber(r.TOTAL_SISTEMA),
    };
    w.days.push(day);
    for (const k of KEYS) w[k] = round2(w[k] + day[k]);
  }

  const out = [...weeks.values()].sort((a, b) => a.del.localeCompare(b.del));
  out.forEach((w) => w.days.sort((a, b) => a.fecha.localeCompare(b.fecha)));
  return out;
}

/** System sales of one day per tab, keyed like the Resumen abonos ('OB' | 'RED' | 'RVB'). */
export const ventaPorPestana = (d: ResumenDay) => ({ OB: d.pasaje + d.recargasOB, RED: d.red, RVB: d.rv });
