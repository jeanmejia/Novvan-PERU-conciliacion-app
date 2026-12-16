import { round2 } from '../lib/utils';
import type { ISODate, Qm, RedDay } from '../types';
import { parseNumber, post, toISODate } from './common';

interface RedRow {
  SEMANA: string;
  FECHA_VENTA: string; // "07/06/26"
  CANTIDAD: string;
  MONTO: string; // "28705,3"
  PROVEEDOR: string;
}

// ASSUMPTION: VNET (Visanet) is Niubiz. Adjust here if your provider codes map differently.
const PROVIDERS: Record<string, keyof Omit<RedDay, 'fecha'>> = {
  FULLCARGA: 'fullcarga',
  VNET: 'niubiz',
  CP: 'cellpower',
  TB: 'tambo',
};

const emptyDay = (fecha: ISODate): RedDay => ({
  fecha,
  fullcarga: { cant: null, monto: 0 },
  niubiz: { cant: null, monto: 0 },
  cellpower: { cant: null, monto: 0 },
  tambo: { cant: null, monto: 0 },
});

export async function fetchRedRecargas(from: ISODate, to: ISODate, signal?: AbortSignal): Promise<RedDay[]> {
  const rows = await post<RedRow>('getRedRecargasByDate', from, to, signal);

  const days = new Map<ISODate, RedDay>();
  for (const r of rows) {
    const key = PROVIDERS[r.PROVEEDOR.trim().toUpperCase()];
    if (!key) {
      console.warn('Proveedor de red de recargas no reconocido:', r);
      continue;
    }
    const fecha = toISODate(r.FECHA_VENTA);
    const day = days.get(fecha) ?? emptyDay(fecha);
    days.set(fecha, day);
    const q: Qm = day[key];
    q.monto = round2(q.monto + parseNumber(r.MONTO));
    q.cant = (q.cant ?? 0) + parseNumber(r.CANTIDAD);
  }
  return [...days.values()].sort((a, b) => a.fecha.localeCompare(b.fecha));
}