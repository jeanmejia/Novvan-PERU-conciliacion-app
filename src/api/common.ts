import { fmtShort } from '../lib/utils';
import type { ISODate } from '../types';

const BASE: string = import.meta.env.VITE_API_BASE ?? '/acsconciliacion';

interface ApiResponse<T> {
  estado: number;
  msj: string;
  result: T[];
}

/** "17916,2" -> 17916.2 ; "1.234,5" -> 1234.5 ; "17916.2" -> 17916.2 */
export function parseNumber(s: string): number {
  const t = String(s ?? '').trim();
  if (!t) return 0;
  const n = t.includes(',') ? Number(t.replace(/\./g, '').replace(',', '.')) : Number(t);
  return Number.isFinite(n) ? n : 0;
}

/** "01/06/26" or "01/06/2026" -> "2026-06-01" */
export function toISODate(fecha: string): ISODate {
  const [d, m, y] = fecha.trim().split('/');
  const year = y.length === 2 ? `20${y}` : y;
  return `${year}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
}

interface CallOptions {
  signal?: AbortSignal;
  /** Treat estado 0 ("No se encontraron registros") as an empty result instead of an error. */
  emptyOk?: boolean;
}

/** POST a JSON body to <BASE>/<path> and return `result`; any other estado throws with the API message. */
export async function call<T>(path: string, body: unknown, { signal, emptyOk }: CallOptions = {}): Promise<T[]> {
  const res = await fetch(`${BASE}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal,
  });
  let data: ApiResponse<T> | null = null;
  try {
    data = (await res.json()) as ApiResponse<T>;
  } catch {
    // not JSON: reported below with the HTTP status
  }
  if (data?.estado === 1) return data.result ?? [];
  if (data?.estado === 0 && emptyOk) return [];
  if (data?.msj) throw new Error(data.msj);
  throw new Error(`El servidor respondió con un error ${res.status} (${path}).`);
}

/** POST { fechainicio, fechafin } (dd/mm/yyyy) to ApiRestAbono_opebus/<endpoint>. A range without sales is an empty list, not an error. */
export const post = <T,>(endpoint: string, from: ISODate, to: ISODate, signal?: AbortSignal): Promise<T[]> =>
  call<T>(`ApiRestAbono_opebus/${endpoint}`, { fechainicio: fmtShort(from), fechafin: fmtShort(to) }, { signal, emptyOk: true });
