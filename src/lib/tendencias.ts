import type { ResumenDay } from '../api/resumen';
import type { IndicadorDay } from '../api/rvIndicadores';
import type { ClearingWeek } from '../api/clearing';
import type { ISODate } from '../types';
import { addDays, round2, semNumber, sum } from './utils';

/** What a chart compares. The color belongs to the series: the same one in every chart, never reused for another. */
export interface Serie {
  id: string;
  nombre: string;
  color: string;
}
interface SerieDiaria<D> extends Serie {
  venta: (d: D) => number;
}

/** Colors checked for color blindness in this order. */
export const AREAS: SerieDiaria<ResumenDay>[] = [
  { id: 'ob', nombre: 'Operadores de bus', color: '#257de0', venta: (d) => d.pasaje + d.recargasOB },
  { id: 'red', nombre: 'Red de Recargas', color: '#f47230', venta: (d) => d.red },
  { id: 'rv', nombre: 'Recargas Virtuales', color: '#00b894', venta: (d) => d.rv },
];

/** Wallets of the virtual top-ups, COSAC and CC together. */
export const BILLETERAS: SerieDiaria<IndicadorDay>[] = [
  { id: 'yape', nombre: 'Yape', color: '#6a4ce2', venta: (d) => d.cosac.yape.monto + d.cc.yape.monto },
  { id: 'plin', nombre: 'Plin', color: '#f2a600', venta: (d) => d.cosac.plin.monto + d.cc.plin.monto },
];
/** Yape started during January 2026: its first weeks are not a normal week of sales, so its chart starts here (SEM 5). */
export const BILLETERAS_DESDE: ISODate = '2026-02-02';

export const CLEARING: Serie[] = [{ id: 'clearing', nombre: 'Clearing', color: '#475569' }];

/** Sales of each series, in their order; null = no data loaded. */
export type Ventas = (number | null)[];

export interface DiaVenta {
  fecha: ISODate;
  ventas: Ventas;
  /** Today or later: having no sales yet is normal, so it is not reported as missing. */
  pendiente: boolean;
}

export interface SemanaVenta {
  lunes: ISODate;
  sem: number;
  ventas: Ventas;
  /** Per series: some day of the week has no data (or has not come yet), so the amount is lower than the real one. */
  parcial: boolean[];
  /** Its amounts are not expected to be complete yet, so what is missing is not reported. */
  enCurso: boolean;
}

/** One item per day of the range. Every series sells every day of the year, so a day at zero is a day not loaded. */
export function ventasPorDia<D extends { fecha: ISODate }>(days: D[], series: SerieDiaria<D>[], from: ISODate, to: ISODate, hoy: ISODate): DiaVenta[] {
  const porFecha = new Map(days.map((d) => [d.fecha, d]));
  const out: DiaVenta[] = [];
  for (let fecha = from; fecha <= to; fecha = addDays(fecha, 1)) {
    const d = porFecha.get(fecha);
    out.push({ fecha, ventas: series.map((s) => (d && round2(s.venta(d))) || null), pendiente: fecha >= hoy });
  }
  return out;
}

/** Groups whole weeks of days (Monday to Sunday). */
export function ventasPorSemana(dias: DiaVenta[]): SemanaVenta[] {
  const out: SemanaVenta[] = [];
  for (let i = 0; i + 7 <= dias.length; i += 7) {
    const semana = dias.slice(i, i + 7);
    const porSerie = semana[0].ventas.map((_, a) => semana.map((d) => d.ventas[a]).filter((v): v is number => v !== null));
    out.push({
      lunes: semana[0].fecha,
      sem: semNumber(semana[0].fecha),
      ventas: porSerie.map((v) => (v.length ? round2(sum(v)) : null)),
      parcial: porSerie.map((v) => v.length < 7),
      enCurso: semana[6].pendiente,
    });
  }
  return out;
}

/**
 * The clearing only exists per week, so a week either has its amount or has none. It always comes one week late:
 * a week is only missing once the following one has ended too.
 */
export function clearingPorSemana(clearing: ClearingWeek[], from: ISODate, to: ISODate, hoy: ISODate): SemanaVenta[] {
  const out: SemanaVenta[] = [];
  for (let lunes = from; lunes <= to; lunes = addDays(lunes, 7)) {
    const monto = clearing.find((w) => w.lunes === lunes)?.monto ?? null;
    out.push({ lunes, sem: semNumber(lunes), ventas: [monto], parcial: [monto === null], enCurso: addDays(lunes, 13) >= hoy });
  }
  return out;
}

export const total = (ventas: Ventas): number | null =>
  ventas.every((v) => v === null) ? null : round2(sum(ventas.map((v) => v ?? 0)));

/** Round axis values from 0 up to at least `max`, in about `n` steps. */
export function marcasEje(max: number, n: number): number[] {
  if (max <= 0) return [0, 100_000]; // nothing to draw: any scale does
  const base = 10 ** Math.floor(Math.log10(max / n));
  const paso = [1, 2, 2.5, 5, 10].map((m) => m * base).find((p) => p * n >= max)!;
  return Array.from({ length: Math.ceil(max / paso) + 1 }, (_, i) => i * paso);
}

/** Axis amount: 1500000 -> "1.5 M", 250000 -> "250 mil". `max` sets one unit for the whole axis. */
export function fmtEje(v: number, max: number): string {
  if (v === 0) return '0';
  return max >= 1e6 ? `${+(v / 1e6).toFixed(2)} M` : `${+(v / 1e3).toFixed(1)} mil`;
}
