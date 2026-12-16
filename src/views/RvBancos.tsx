import { fetchRvBancos } from "../api/rvBancos";
import { COMPARACION, useComparacionAbonos } from "../components/Abonos";
import { ApiStatus } from "../components/ApiStatus";
import { cantMonto, pairs, type ColKind, type HeadCell } from "../components/GroupedTable";
import { UploadAbonos } from "../components/UploadAbonos";
import { WeeklyTables } from "../components/WeeklyTables";
import { useWeekData } from "../hooks/useWeekData";
import { ABONOS } from "../lib/abonosConfig";
import { BANKS, bancosCant, bancosTotal } from "../lib/totals";
import { qm } from "../lib/utils";
import type { BancosDay, ISODate } from "../types";

const cfg = ABONOS.RVB;
const W = "bg-white text-slate-900";
const G = "bg-soft-green text-slate-900";
const B = "bg-soft-blue text-slate-900";
const bankHeads = BANKS.map(([label]) => ({ label, colSpan: 2, className: W }));
const head: HeadCell[][] = [
  [{ label: "VENTA DE RECARGAS VIRTUALES", colSpan: 18, className: G }],
  [
    { label: "TAPEADOS", colSpan: 8, className: B },
    { label: "NO TAPEADOS", colSpan: 8, className: B },
    { label: "TOTAL SISTEMA", colSpan: 2, rowSpan: 2, className: W },
  ],
  [...bankHeads, ...bankHeads],
  Array.from({ length: 9 }, () => cantMonto(W)).flat(),
];
const cols: ColKind[] = [...pairs(8), "qty", "moneyBold"];
/** System sales of one day per bank, tapeados + no tapeados (same as TOTAL SISTEMA). */
const porDia = (d: BancosDay) =>
  Object.fromEntries(BANKS.map(([, k]) => [k, d.tapeados[k].monto + d.noTapeados[k].monto]));

interface Props {
  from: ISODate;
  to: ISODate;
  onGoToWeek: (monday: ISODate) => void;
}

export function RvBancos({ from, to, onGoToWeek }: Props) {
  const { data, loading, error, retry } = useWeekData(fetchRvBancos, from, to);
  const abonos = useComparacionAbonos(COMPARACION.RVB, from, to, data, porDia);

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
            return [
              ...BANKS.flatMap(([, k]) => qm(d?.tapeados[k])),
              ...BANKS.flatMap(([, k]) => qm(d?.noTapeados[k])),
              d ? bancosCant(d) : null,
              d ? bancosTotal(d) : null,
            ];
          }}
        />
      )}
    </div>
  );
}
