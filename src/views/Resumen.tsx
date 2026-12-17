import { fetchResumen, ventaPorPestana, type ResumenDay } from "../api/resumen";
import { COMPARACION, useComparacionAbonos } from "../components/Abonos";
import { Atenuado } from "../components/Atenuado";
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

interface Props {
  from: ISODate;
  to: ISODate;
  /** Goes to a tab ('OB' | 'RED' | 'RVB') on the week of `monday`. */
  onIr: (clave: string, monday: ISODate) => void;
}

export function Resumen({ from, to, onIr }: Props) {
  const { data, loading, error, retry } = useWeekData(fetchResumen, from, to);
  const days = data.flatMap((w) => w.days);
  const byDate = new Map<ISODate, ResumenDay>(days.map((d) => [d.fecha, d]));
  const abonos = useComparacionAbonos(COMPARACION.RESUMEN, from, to, days, ventaPorPestana, { onIr });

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
            leadClass="bg-sem text-white"
            empty={data.length === 0}
            cellsFor={(f) => {
              const d = byDate.get(f);
              return d ? [d.pasaje, d.recargasOB, d.red, d.rv, d.total] : cols.map(() => null);
            }}
            detalleExtra={abonos.detalle}
            marcaSemana={abonos.marca}
            beforeWeeks={abonos.kpis}
          />
        </Atenuado>
      )}
    </div>
  );
}
