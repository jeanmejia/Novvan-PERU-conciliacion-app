import { fetchVentaOB } from "../api/ventaOB";
import { COMPARACION, useComparacionAbonos } from "../components/Abonos";
import { ApiStatus } from "../components/ApiStatus";
import { cantMonto, pairs, type ColKind, type HeadCell } from "../components/GroupedTable";
import { UploadAbonos } from "../components/UploadAbonos";
import { WeeklyTables } from "../components/WeeklyTables";
import { useWeekData } from "../hooks/useWeekData";
import { ABONOS } from "../lib/abonosConfig";
import { OB_KEYS, obCant, obMonto } from "../lib/totals";
import { qm } from "../lib/utils";
import type { ISODate, OBDay } from "../types";

const cfg = ABONOS.OB;
const C = "bg-ctga text-white";
const J = "bg-cjmf text-white";
const P = "bg-cpab text-white";
const W = "bg-white text-slate-900";
const PASAJE = "VENTA DE PASAJE";
const RECARGA = "VENTA DE RECARGA";

const head: HeadCell[][] = [
  [
    { label: "CTGA", colSpan: 4, rowSpan: 2, className: C },
    { label: "CJMF", colSpan: 2, rowSpan: 2, className: J },
    { label: "CPAB", colSpan: 8, className: P },
    { label: "TOTAL SISTEMA", colSpan: 2, rowSpan: 3, className: W },
  ],
  [
    { label: "FUTURO EXPRESS", colSpan: 4, className: P },
    { label: "NUEVA ALTERNATIVA", colSpan: 4, className: P },
  ],
  [
    { label: PASAJE, colSpan: 2, className: C },
    { label: RECARGA, colSpan: 2, className: C },
    { label: RECARGA, colSpan: 2, className: J },
    { label: PASAJE, colSpan: 2, className: P },
    { label: RECARGA, colSpan: 2, className: P },
    { label: PASAJE, colSpan: 2, className: P },
    { label: RECARGA, colSpan: 2, className: P },
  ],
  [
    ...cantMonto(C),
    ...cantMonto(C),
    ...cantMonto(J),
    ...cantMonto(P),
    ...cantMonto(P),
    ...cantMonto(P),
    ...cantMonto(P),
    ...cantMonto(W),
  ],
];
const cols: ColKind[] = [...pairs(7), "qty", "moneyBold"];
/** System sales of one day per operator (pasaje + recarga), keys of the abonos catalog. */
const porDia = ({ v }: OBDay) => ({
  ctga: v.ctgaPasaje.monto + v.ctgaRecarga.monto,
  cjmf: v.cjmfRecarga.monto,
  futuro: v.futuroPasaje.monto + v.futuroRecarga.monto,
  nueva: v.nuevaPasaje.monto + v.nuevaRecarga.monto,
});

interface Props {
  from: ISODate;
  to: ISODate;
  onGoToWeek: (monday: ISODate) => void;
}

export function VentaOB({ from, to, onGoToWeek }: Props) {
  const { data, loading, error, retry } = useWeekData(fetchVentaOB, from, to);
  const abonos = useComparacionAbonos(COMPARACION.OB, from, to, data, porDia);

  return (
    <div className="space-y-5">
      <p className="text-sm text-slate-600">
        Venta de pasajes y recargas realizadas por los operadores de buses. No
        incluye información de MDS.
      </p>
      <UploadAbonos cfg={cfg} from={from} to={to} onSaved={abonos.recargar} onGoToWeek={onGoToWeek} />
      <ApiStatus loading={loading} error={error} onRetry={retry} />
      <ApiStatus loading={false} error={abonos.error} onRetry={abonos.recargar} what="los abonos" />
      {!loading && !error && (
        <WeeklyTables
          from={from}
          to={to}
          head={head}
          cols={cols}
          empty={data.length === 0}
          weekExtra={abonos.weekExtra}
          afterWeeks={abonos.afterWeeks}
          cellsFor={(f) => {
            const d = data.find((x) => x.fecha === f);
            return [...OB_KEYS.flatMap((k) => qm(d?.v[k])), d ? obCant(d) : null, d ? obMonto(d) : null];
          }}
        />
      )}
    </div>
  );
}
