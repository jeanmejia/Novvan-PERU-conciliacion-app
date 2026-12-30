import { fetchVentaOB } from "../api/ventaOB";
import { COMPARACION, useComparacionAbonos } from "../components/Abonos";
import { Atenuado } from "../components/Atenuado";
import { ApiStatus } from "../components/ApiStatus";
import { cantMonto, pairs, type ColKind, type HeadCell } from "../components/GroupedTable";
import { WeeklyTables } from "../components/WeeklyTables";
import { useWeekData } from "../hooks/useWeekData";
import { OB_KEYS, obCant, obMonto } from "../lib/totals";
import { qm } from "../lib/utils";
import type { ISODate, OBDay } from "../types";

// Each operator has a light tint of its color, softer still in the headers below its name
const C = { titulo: "bg-ctga text-slate-900", suave: "bg-ctga-soft text-slate-900" };
const J = { titulo: "bg-cjmf text-slate-900", suave: "bg-cjmf-soft text-slate-900" };
const P = { titulo: "bg-cpab text-slate-900", suave: "bg-cpab-soft text-slate-900" };
const W = "bg-white text-slate-900";
const PASAJE = "VENTA DE PASAJE";
const RECARGA = "VENTA DE RECARGA";

const head: HeadCell[][] = [
  [
    { label: "CTGA", colSpan: 4, rowSpan: 2, className: C.titulo },
    { label: "CJMF", colSpan: 2, rowSpan: 2, className: J.titulo },
    { label: "CPAB", colSpan: 8, className: P.titulo },
    { label: "TOTAL SISTEMA", colSpan: 2, rowSpan: 3, className: W },
  ],
  [
    { label: "FUTURO EXPRESS", colSpan: 4, className: P.titulo },
    { label: "NUEVA ALTERNATIVA", colSpan: 4, className: P.titulo },
  ],
  [
    { label: PASAJE, colSpan: 2, className: C.suave },
    { label: RECARGA, colSpan: 2, className: C.suave },
    { label: RECARGA, colSpan: 2, className: J.suave },
    { label: PASAJE, colSpan: 2, className: P.suave },
    { label: RECARGA, colSpan: 2, className: P.suave },
    { label: PASAJE, colSpan: 2, className: P.suave },
    { label: RECARGA, colSpan: 2, className: P.suave },
  ],
  [
    ...cantMonto(C.suave),
    ...cantMonto(C.suave),
    ...cantMonto(J.suave),
    ...cantMonto(P.suave),
    ...cantMonto(P.suave),
    ...cantMonto(P.suave),
    ...cantMonto(P.suave),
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
  /** Changes after an upload or a void: reloads the abonos. */
  refresh: number;
  /** Opens the upload for the week of `monday` (the "Subir" link of the table). */
  onSubir: (monday: ISODate) => void;
}

export function VentaOB({ from, to, refresh, onSubir }: Props) {
  const { data, loading, error, retry } = useWeekData(fetchVentaOB, from, to);
  const abonos = useComparacionAbonos(COMPARACION.OB, from, to, data, porDia, { refresh, onSubir });

  return (
    <div className="space-y-5">
      <ApiStatus
        fuentes={[
          { que: "las ventas", error, reintentar: retry },
          { que: "los abonos", error: abonos.error, reintentar: abonos.recargar },
        ]}
      />
      {!error && (
        <Atenuado loading={loading}>
          <WeeklyTables
            from={from}
            to={to}
            head={head}
            cols={cols}
            empty={data.length === 0}
            detalleExtra={abonos.detalle}
            marcaSemana={abonos.marca}
            beforeWeeks={abonos.kpis}
            cellsFor={(f) => {
              const d = data.find((x) => x.fecha === f);
              return [...OB_KEYS.flatMap((k) => qm(d?.v[k])), d ? obCant(d) : null, d ? obMonto(d) : null];
            }}
          />
        </Atenuado>
      )}
    </div>
  );
}
