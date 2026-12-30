import { addDays } from '../lib/utils';
import type { ISODate } from '../types';
import { parseNumber, post, toISODate } from './common';

interface ClearingRow {
  ANIO: string;
  SEMANA: string;
  FECHA_INI: string; // Monday, "14/12/26"
  FECHA_FIN: string; // Sunday
  CLEARING_TABLA: string;
}

export interface ClearingWeek {
  lunes: ISODate;
  monto: number;
}

/** Clearing amount per week. The endpoint answers with the whole year, so only the weeks of the range are kept. */
export async function fetchClearing(from: ISODate, to: ISODate, signal?: AbortSignal): Promise<ClearingWeek[]> {
  const rows = await post<ClearingRow>('getClearingByDate', from, to, signal);
  return rows
    .map((r) => ({ lunes: toISODate(r.FECHA_INI), monto: parseNumber(r.CLEARING_TABLA) }))
    .filter((w) => w.lunes >= from && addDays(w.lunes, 6) <= to);
}
