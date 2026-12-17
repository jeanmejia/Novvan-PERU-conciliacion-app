import { fetchRvBancos } from "../api/rvBancos";
import { COMPARACION, useComparacionAbonos } from "../components/Abonos";
import { Atenuado } from "../components/Atenuado";
import { ApiStatus } from "../components/ApiStatus";
import { cantMonto, pairs, type ColKind, type HeadCell } from "../components/GroupedTable";
import { WeeklyTables } from "../components/WeeklyTables";
import { useWeekData } from "../hooks/useWeekData";
import { BANKS, bancosCant, bancosTotal } from "../lib/totals";
import { qm } from "../lib/utils";
import type { BancosDay, ISODate } from "../types";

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
  /** Changes after an upload or a void: reloads the abonos. */
  refresh: number;
  /** Opens the upload for the week of `monday` (the "Subir" link of the table). */
  onSubir: (monday: ISODate) => void;
}

export function RvBancos({ from, to, refresh, onSubir }: Props) {
  const { data, loading, error, retry } = useWeekData(fetchRvBancos, from, to);
  const abonos = useComparacionAbonos(COMPARACION.RVB, from, to, data, porDia, { refresh, onSubir });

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
              return [
                ...BANKS.flatMap(([, k]) => qm(d?.tapeados[k])),
                ...BANKS.flatMap(([, k]) => qm(d?.noTapeados[k])),
                d ? bancosCant(d) : null,
                d ? bancosTotal(d) : null,
              ];
            }}
          />
        </Atenuado>
      )}
    </div>
  );
}
