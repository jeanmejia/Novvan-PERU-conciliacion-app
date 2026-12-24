import { fmtShort, round2 } from '../lib/utils';
import type { ISODate, Qm } from '../types';
import { call, parseNumber, toISODate } from './common';

/** One row per date, operation and bank. */
interface IndicadorRow {
  FECHA_VENTA: string;
  OPERACION: string; // 1 = COSAC, 2 = CC
  ENTIDAD_PAGO: string; // 1 Interbank, 2 BCP, 3 BBVA, 4 Scotiabank
  CANT_TAP_COSAC: string;
  MONTO_TAP_COSAC: string;
  CANT_TAP_CC: string;
  MONTO_TAP_CC: string;
  CANT_NO_TAP: string;
  MONTO_NO_TAP: string;
}

const OPERACION_CC = '2';
/** Yape is BCP; the other banks pay through Plin. */
const ENTIDAD_YAPE = '2';

type Billeteras = Record<'plin' | 'yape', Qm & { cant: number }>;
export interface IndicadorDay {
  fecha: ISODate;
  cosac: Billeteras;
  cc: Billeteras;
}

const vacio = (): Billeteras => ({ plin: { cant: 0, monto: 0 }, yape: { cant: 0, monto: 0 } });

/**
 * Virtual top-ups per day, split by where they belong: tapped ones by the place of the tap
 * (TAP_COSAC / TAP_CC), whatever their operation; those not tapped yet, by their operation.
 * RV-CC is the same figure as TOTAL SISTEMA of the Recargas Virtuales tab.
 */
export async function fetchRvIndicadores(from: ISODate, to: ISODate, signal?: AbortSignal): Promise<IndicadorDay[]> {
  const rows = await call<IndicadorRow>(
    'ApiRestAbono_opebus/getRvIndicadoresByDate',
    { fechainicio: fmtShort(from), fechafin: fmtShort(to) },
    { signal, emptyOk: true },
  );

  const days = new Map<ISODate, IndicadorDay>();
  for (const r of rows) {
    const fecha = toISODate(r.FECHA_VENTA);
    const day = days.get(fecha) ?? { fecha, cosac: vacio(), cc: vacio() };
    days.set(fecha, day);

    const billetera = r.ENTIDAD_PAGO === ENTIDAD_YAPE ? 'yape' : 'plin';
    const sumar = (destino: Billeteras, cant: string, monto: string) => {
      const q = destino[billetera];
      q.cant += parseNumber(cant);
      q.monto = round2(q.monto + parseNumber(monto));
    };
    sumar(day.cosac, r.CANT_TAP_COSAC, r.MONTO_TAP_COSAC);
    sumar(day.cc, r.CANT_TAP_CC, r.MONTO_TAP_CC);
    sumar(r.OPERACION === OPERACION_CC ? day.cc : day.cosac, r.CANT_NO_TAP, r.MONTO_NO_TAP);
  }
  return [...days.values()].sort((a, b) => a.fecha.localeCompare(b.fecha));
}
