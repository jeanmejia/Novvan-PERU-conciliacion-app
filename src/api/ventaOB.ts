import { OB_KEYS } from "../lib/totals";
import { round2 } from "../lib/utils";
import type { ISODate, OBDay, OBKey, Qm } from "../types";
import { parseNumber, post, toISODate } from "./common";

const EXCLUDED_OPERATORS = ["MDS"];

type Kind = "Pasaje" | "Recarga";

interface PasajeRow {
  FECHA: string;
  MONTO_VENTA_PASAJES: string;
  CANT_VENTA_PASAJES: string;
  OPERADOR: string;
  CONSORCIO: string | null;
}
interface RecargaRow {
  FECHA_VENTA: string;
  OPERADOR: string;
  CONSORCIO: string | null;
  VENTA_TARJETAS: string;
  VENTA_RECARGAS: string;
}
interface CantRow {
  FECHA_VENTA: string;
  OPERADOR: string;
  CONSORCIO: string | null;
  CANT_RECARGA: string;
}

function keyOf(
  operador: string,
  consorcio: string | null,
  kind: Kind,
): OBKey | null {
  const op = operador.trim().toUpperCase();
  if (op === "CTGA") return `ctga${kind}`;
  if (op === "CJMF") return kind === "Recarga" ? "cjmfRecarga" : null; // CJMF has no pasaje
  if (op === "CPAB") {
    const c = (consorcio ?? "").trim().toLowerCase();
    if (c === "futuro express") return `futuro${kind}`;
    if (c === "nueva alternativa") return `nueva${kind}`;
  }
  return null;
}

const emptyDay = (fecha: ISODate): OBDay => ({
  fecha,
  v: Object.fromEntries(
    OB_KEYS.map((k) => [k, { cant: null, monto: 0 }]),
  ) as OBDay["v"],
});

/** Calls the three APIs in parallel and merges them into one OBDay per date. */
export async function fetchVentaOB(
  from: ISODate,
  to: ISODate,
  signal?: AbortSignal,
): Promise<OBDay[]> {
  const [pasaje, recarga, cant] = await Promise.all([
    post<PasajeRow>("getVentaPasajeByDate", from, to, signal),
    post<RecargaRow>("getVentaRecargaByDate", from, to, signal),
    post<CantRow>("getCantRecargaByDate", from, to, signal),
  ]);

  const days = new Map<ISODate, OBDay>();
  const slot = (
    fecha: string,
    operador: string,
    consorcio: string | null,
    kind: Kind,
  ): Qm | null => {
    if (EXCLUDED_OPERATORS.includes(operador.trim().toUpperCase())) return null;
    const key = keyOf(operador, consorcio, kind);
    if (!key) {
      console.warn("Fila de venta OB no reconocida:", {
        fecha,
        operador,
        consorcio,
        kind,
      });
      return null;
    }
    const iso = toISODate(fecha);
    const day = days.get(iso) ?? emptyDay(iso);
    days.set(iso, day);
    return day.v[key];
  };

  for (const r of pasaje) {
    const q = slot(r.FECHA, r.OPERADOR, r.CONSORCIO, "Pasaje");
    if (!q) continue;
    q.monto = round2(q.monto + parseNumber(r.MONTO_VENTA_PASAJES));
    q.cant = (q.cant ?? 0) + parseNumber(r.CANT_VENTA_PASAJES);
  }
  for (const r of recarga) {
    const q = slot(r.FECHA_VENTA, r.OPERADOR, r.CONSORCIO, "Recarga");
    if (q) q.monto = round2(q.monto + parseNumber(r.VENTA_RECARGAS)); // VENTA_TARJETAS is not used
  }
  for (const r of cant) {
    const q = slot(r.FECHA_VENTA, r.OPERADOR, r.CONSORCIO, "Recarga");
    if (q) q.cant = (q.cant ?? 0) + parseNumber(r.CANT_RECARGA);
  }

  return [...days.values()].sort((a, b) => a.fecha.localeCompare(b.fecha));
}
