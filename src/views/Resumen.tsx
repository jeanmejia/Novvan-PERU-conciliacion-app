import { fetchResumen, type ResumenDay } from "../api/resumen";
import { COMPARACION, useComparacionAbonos } from "../components/Abonos";
import { ApiStatus } from "../components/ApiStatus";
import type { ColKind, HeadCell } from "../components/GroupedTable";
import { WeeklyTables } from "../components/WeeklyTables";
import { useWeekData } from "../hooks/useWeekData";
import type { ISODate } from "../types";

const W = "bg-white text-slate-900";
const head: HeadCell[][] = [
  [
    { label: "OPERADOR DE BUS", colSpan: 2, className: W },
    { label: "RED DE RECARGAS", rowSpan: 2, className: W },
    { label: "RECARGAS VIRTUALES", rowSpan: 2, className: W },
    { label: "TOTAL SISTEMA", rowSpan: 2, className: W },
  ],
  [
    { label: "VENTA DE PASAJE", className: W },
    { label: "VENTA DE RECARGAS", className: W },
  ],
];
const cols: ColKind[] = ["money", "money", "money", "money", "moneyBold"];

/** System sales of one day per tab (the claves of COMPARACION.RESUMEN). */
const porDia = (d: ResumenDay) => ({ OB: d.pasaje + d.recargasOB, RED: d.red, RVB: d.rv });

export function Resumen({ from, to }: { from: ISODate; to: ISODate }) {
  const { data, loading, error, retry } = useWeekData(fetchResumen, from, to);
  const days = data.flatMap((w) => w.days);
  const byDate = new Map<ISODate, ResumenDay>(days.map((d) => [d.fecha, d]));
  const abonos = useComparacionAbonos(COMPARACION.RESUMEN, from, to, days, porDia);

  return (
    <div className="space-y-5">
      <ApiStatus loading={loading} error={error} onRetry={retry} />
      <ApiStatus loading={false} error={abonos.error} onRetry={abonos.recargar} what="los abonos" />
      {!loading && !error && (
        <WeeklyTables
          from={from}
          to={to}
          head={head}
          cols={cols}
          leadClass="bg-sem text-white"
          empty={data.length === 0}
          cellsFor={(f) => {
            const d = byDate.get(f);
            return d ? [d.pasaje, d.recargasOB, d.red, d.rv, d.total] : cols.map(() => null);
          }}
          weekExtra={abonos.weekExtra}
          afterWeeks={abonos.afterWeeks}
        />
      )}
    </div>
  );
}
