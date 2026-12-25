import { fetchRvIndicadores, type IndicadorDay } from "../api/rvIndicadores";
import { ApiStatus } from "../components/ApiStatus";
import { Atenuado } from "../components/Atenuado";
import type { Cell, ColKind, HeadCell } from "../components/GroupedTable";
import { WeeklyTables } from "../components/WeeklyTables";
import { useWeekData } from "../hooks/useWeekData";
import { round2 } from "../lib/utils";
import type { ISODate } from "../types";

const W = "bg-white text-slate-900";
const G = "bg-soft-green text-slate-900";
const B = "bg-soft-blue text-slate-900";
const billeteras = (total: string): HeadCell[] => [
  { label: "PLIN", colSpan: 2, className: W },
  { label: "YAPE", colSpan: 2, className: W },
  { label: total, colSpan: 3, className: W },
];
const cant: HeadCell = { label: "CANT", className: W };
const monto: HeadCell = { label: "MONTO", className: W };
const montoRecarga: HeadCell = { label: "MONTO RECARGA", className: W };
const grupo = [cant, monto, cant, monto, cant, montoRecarga, { label: "%", className: W }];
// Same header design as the Recargas Virtuales tab
const head: HeadCell[][] = [
  [{ label: "INDICADORES DE RECARGAS VIRTUALES", colSpan: 16, className: G }],
  [
    { label: "TOTAL RV", colSpan: 2, rowSpan: 2, className: W },
    { label: "RV-COSAC", colSpan: 7, className: B },
    { label: "RV-CC", colSpan: 7, className: B },
  ],
  [...billeteras("RV-COSAC"), ...billeteras("RV-CC")],
  [cant, montoRecarga, ...grupo, ...grupo],
];
const colsGrupo: ColKind[] = ["qty", "money", "qty", "money", "qty", "total", "pct"];
const cols: ColKind[] = ["qty", "moneyBold", ...colsGrupo, ...colsGrupo];

// Positions in `cols`: amount of the whole row and, per group, its amount and its %
const TOTAL = 1;
const PORCENTAJES = [
  { monto: 7, pct: 8 },
  { monto: 14, pct: 15 },
];

/** Fills in each group's share of the total amount: a % cannot be added up, so totals work it out again. */
function conPorcentajes(cells: Cell[]): Cell[] {
  const total = cells[TOTAL];
  const out = [...cells];
  for (const p of PORCENTAJES) {
    const v = cells[p.monto];
    out[p.pct] = typeof v === "number" && typeof total === "number" && total !== 0 ? (v / total) * 100 : null;
  }
  return out;
}

function celdas(d?: IndicadorDay): Cell[] {
  if (!d) return cols.map(() => null);
  const grupos = [d.cosac, d.cc].map(({ plin, yape }) => ({
    plin,
    yape,
    cant: plin.cant + yape.cant,
    monto: round2(plin.monto + yape.monto),
  }));
  return [
    grupos[0].cant + grupos[1].cant,
    round2(grupos[0].monto + grupos[1].monto),
    ...grupos.flatMap((g) => [g.plin.cant, g.plin.monto, g.yape.cant, g.yape.monto, g.cant, g.monto, null]),
  ];
}

/** Virtual top-ups split between COSAC and the corredores complementarios. Read-only: it has no abonos. */
export function RvIndicadores({ from, to }: { from: ISODate; to: ISODate }) {
  const { data, loading, error, retry } = useWeekData(fetchRvIndicadores, from, to);

  return (
    <div className="space-y-5">
      <ApiStatus fuentes={[{ que: "los indicadores", error, reintentar: retry }]} />
      {!error && (
        <Atenuado loading={loading}>
          <WeeklyTables
            from={from}
            to={to}
            head={head}
            cols={cols}
            empty={data.length === 0}
            cellsFor={(f) => celdas(data.find((d) => d.fecha === f))}
            completar={conPorcentajes}
          />
        </Atenuado>
      )}
    </div>
  );
}
