import { fetchRedRecargas } from "../api/redRecargas";
import { COMPARACION, useComparacionAbonos } from "../components/Abonos";
import { Atenuado } from "../components/Atenuado";
import { ApiStatus } from "../components/ApiStatus";
import { cantMonto, pairs, type ColKind, type HeadCell } from "../components/GroupedTable";
import { WeeklyTables } from "../components/WeeklyTables";
import { useWeekData } from "../hooks/useWeekData";
import { RETAILERS, redCant, redTotal } from "../lib/totals";
import { qm } from "../lib/utils";
import type { ISODate, RedDay } from "../types";

const W = "bg-white text-slate-900";
// Each retailer has a light tint of its brand color, softer still in CANT and MONTO
const COLOR: Record<(typeof RETAILERS)[number][1], { titulo: string; suave: string }> = {
  fullcarga: { titulo: "bg-fullcarga text-slate-900", suave: "bg-fullcarga-soft text-slate-900" },
  niubiz: { titulo: "bg-niubiz text-slate-900", suave: "bg-niubiz-soft text-slate-900" },
  cellpower: { titulo: "bg-cellpower text-slate-900", suave: "bg-cellpower-soft text-slate-900" },
  tambo: { titulo: "bg-tambo text-slate-900", suave: "bg-tambo-soft text-slate-900" },
};
const head: HeadCell[][] = [
  [{ label: "VENTA DE RECARGAS", colSpan: 10, className: W }],
  [
    ...RETAILERS.map(([label, k]) => ({ label, colSpan: 2, className: COLOR[k].titulo })),
    { label: "TOTALES", colSpan: 2, className: W },
  ],
  [...RETAILERS.flatMap(([, k]) => cantMonto(COLOR[k].suave)), ...cantMonto(W)],
];
const cols: ColKind[] = [...pairs(4), "qty", "moneyBold"];
/** System sales of one day per retailer (keys of the abonos catalog). */
const porDia = (d: RedDay) => Object.fromEntries(RETAILERS.map(([, k]) => [k, d[k].monto]));

interface Props {
  from: ISODate;
  to: ISODate;
  /** Changes after an upload or a void: reloads the abonos. */
  refresh: number;
  /** Opens the upload for the week of `monday` (the "Subir" link of the table). */
  onSubir: (monday: ISODate) => void;
}

export function RedRecargas({ from, to, refresh, onSubir }: Props) {
  const { data, loading, error, retry } = useWeekData(fetchRedRecargas, from, to);
  const abonos = useComparacionAbonos(COMPARACION.RED, from, to, data, porDia, { refresh, onSubir });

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
              return [...RETAILERS.flatMap(([, k]) => qm(d?.[k])), d ? redCant(d) : null, d ? redTotal(d) : null];
            }}
          />
        </Atenuado>
      )}
    </div>
  );
}
