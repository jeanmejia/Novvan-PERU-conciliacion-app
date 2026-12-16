import { fetchRedRecargas } from "../api/redRecargas";
import { COMPARACION, useComparacionAbonos } from "../components/Abonos";
import { ApiStatus } from "../components/ApiStatus";
import { cantMonto, pairs, type ColKind, type HeadCell } from "../components/GroupedTable";
import { UploadAbonos } from "../components/UploadAbonos";
import { WeeklyTables } from "../components/WeeklyTables";
import { useWeekData } from "../hooks/useWeekData";
import { ABONOS } from "../lib/abonosConfig";
import { RETAILERS, redCant, redTotal } from "../lib/totals";
import { qm } from "../lib/utils";
import type { ISODate, RedDay } from "../types";

const cfg = ABONOS.RED;
const W = "bg-white text-slate-900";
const head: HeadCell[][] = [
  [{ label: "VENTA DE RECARGAS", colSpan: 10, className: W }],
  [
    ...RETAILERS.map(([label]) => ({ label, colSpan: 2, className: W })),
    { label: "TOTALES", colSpan: 2, className: W },
  ],
  Array.from({ length: 5 }, () => cantMonto(W)).flat(),
];
const cols: ColKind[] = [...pairs(4), "qty", "moneyBold"];
/** System sales of one day per retailer (keys of the abonos catalog). */
const porDia = (d: RedDay) => Object.fromEntries(RETAILERS.map(([, k]) => [k, d[k].monto]));

interface Props {
  from: ISODate;
  to: ISODate;
  onGoToWeek: (monday: ISODate) => void;
}

export function RedRecargas({ from, to, onGoToWeek }: Props) {
  const { data, loading, error, retry } = useWeekData(fetchRedRecargas, from, to);
  const abonos = useComparacionAbonos(COMPARACION.RED, from, to, data, porDia);

  return (
    <div className="space-y-5">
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
            return [...RETAILERS.flatMap(([, k]) => qm(d?.[k])), d ? redCant(d) : null, d ? redTotal(d) : null];
          }}
        />
      )}
    </div>
  );
}
