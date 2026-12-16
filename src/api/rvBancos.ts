import { round2 } from '../lib/utils';
import type { Bank, BancosDay, ISODate, Qm } from '../types';
import { parseNumber, post, toISODate } from './common';

// Fields look like CANT_TAP_BBVA / MONTO_NOTAP_BBVA: tapeados (TAP) and no tapeados (NOTAP) per bank, one row per date
type RvRow = Record<string, string>;

const SUFFIX: Record<Bank, string> = {
  scotiabank: 'SCTBK',
  bbva: 'BBVA',
  interbank: 'IBK',
  bcp: 'BCP',
};

const emptyQm = (): Qm => ({ cant: null, monto: 0 });
const emptyBanks = (): Record<Bank, Qm> => ({
  scotiabank: emptyQm(),
  bbva: emptyQm(),
  interbank: emptyQm(),
  bcp: emptyQm(),
});

export async function fetchRvBancos(from: ISODate, to: ISODate, signal?: AbortSignal): Promise<BancosDay[]> {
  const rows = await post<RvRow>('getRvBancosByDate', from, to, signal);

  const days = new Map<ISODate, BancosDay>();
  for (const r of rows) {
    const fecha = toISODate(r.FECHA_VENTA);
    const day = days.get(fecha) ?? { fecha, tapeados: emptyBanks(), noTapeados: emptyBanks() };
    days.set(fecha, day);
        for (const bank of Object.keys(SUFFIX) as Bank[]) {
      for (const [group, prefix] of [
        ['tapeados', 'TAP'],
        ['noTapeados', 'NOTAP'],
      ] as const) {
        const q = day[group][bank];
        q.monto = round2(q.monto + parseNumber(r[`MONTO_${prefix}_${SUFFIX[bank]}`]));
        q.cant = (q.cant ?? 0) + parseNumber(r[`CANT_${prefix}_${SUFFIX[bank]}`]);
      }
    }
  }
  return [...days.values()].sort((a, b) => a.fecha.localeCompare(b.fecha));
}