import { useState } from "react";
import { fetchClearing, type ClearingWeek } from "../api/clearing";
import { fetchRvIndicadores, type IndicadorDay } from "../api/rvIndicadores";
import { ApiStatus } from "../components/ApiStatus";
import { Atenuado } from "../components/Atenuado";
import { cantMonto, totalsRow, type Cell, type ColKind, type HeadCell } from "../components/GroupedTable";
import { colsSemanales, sinPorcentajes, WeeklyTables, type ColumnaSemana } from "../components/WeeklyTables";
import { useWeekData } from "../hooks/useWeekData";
import { guardarArchivo } from "../lib/guardarArchivo";
import { generarExcelTablas } from "../lib/tablaExcel";
import { addDays, anioSemana, fmtDay, round2, semNumber, todayISO, weekStart } from "../lib/utils";
import type { ISODate } from "../types";

const W = "bg-white text-slate-900";
const G = "bg-soft-green text-slate-900";
// Each group has its color: gray for COSAC, red for CC (strong in its title, soft in the headers below)
const COSAC = { titulo: "bg-rv-cosac text-white", suave: "bg-rv-cosac-soft text-slate-900" };
const CC = { titulo: "bg-rv-cc text-white", suave: "bg-rv-cc-soft text-slate-900" };
// And each wallet its brand color, the same in both groups (dark text on Plin's: white is hard to read on it)
const PLIN = { titulo: "bg-plin text-slate-900", suave: "bg-plin-soft text-slate-900" };
const YAPE = { titulo: "bg-yape text-white", suave: "bg-yape-soft text-slate-900" };
const billeteras = (total: string, className: string): HeadCell[] => [
  { label: "PLIN", colSpan: 2, className: PLIN.titulo },
  { label: "YAPE", colSpan: 2, className: YAPE.titulo },
  { label: total, colSpan: 3, className },
];
const cant: HeadCell = { label: "CANT", className: W };
const montoRecarga: HeadCell = { label: "MONTO RECARGA", className: W };
const grupo = (className: string): HeadCell[] => [
  ...cantMonto(PLIN.suave),
  ...cantMonto(YAPE.suave),
  ...["CANT", "MONTO RECARGA", "%"].map((label) => ({ label, className })),
];
const head: HeadCell[][] = [
  [{ label: "RECARGAS VIRTUALES - INDICADORES SEMANALES", colSpan: 16, className: G }],
  [
    { label: "TOTAL RV", colSpan: 2, rowSpan: 2, className: W },
    { label: "RV-COSAC", colSpan: 7, className: COSAC.titulo },
    { label: "RV-CC", colSpan: 7, className: CC.titulo },
  ],
  [...billeteras("RV-COSAC", COSAC.suave), ...billeteras("RV-CC", CC.suave)],
  [cant, montoRecarga, ...grupo(COSAC.suave), ...grupo(CC.suave)],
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

/** Clearing of each week; "-" in the weeks not loaded yet. */
const columnaClearing = (clearing: ClearingWeek[]): ColumnaSemana => ({
  head: { label: "CLEARING", className: W },
  kind: "total",
  valor: (lunes) => clearing.find((w) => w.lunes === lunes)?.monto ?? null,
});

/** Excel with the weeks shown: a sheet by week, as in the table, and another by day. */
function excelIndicadores(data: IndicadorDay[], clearing: ColumnaSemana | undefined, from: ISODate, to: ISODate): Promise<Blob> {
  const porFecha = new Map(data.map((d) => [d.fecha, d]));
  const guia = (label: string): HeadCell => ({ label, rowSpan: head.length, className: W });
  const conGuias = (...labels: string[]) => [[...labels.map(guia), ...head[0]], ...head.slice(1)];
  // Totals of the data columns, after the two lead columns of both sheets
  const totales = (rows: Cell[][], kinds: ColKind[]) => [null, null, ...conPorcentajes(totalsRow("", rows, kinds).slice(2))];
  const colsSemana: ColKind[] = ["text", "text", ...colsSemanales(cols), ...(clearing ? [clearing.kind] : [])];
  const colsDia: ColKind[] = ["text", "date", ...cols];

  const semanas: Cell[][] = [];
  const dias: Cell[][] = [];
  for (let lunes = from; lunes <= to; lunes = addDays(lunes, 7)) {
    const sem = semNumber(lunes);
    const filas = Array.from({ length: 7 }, (_, i) => addDays(lunes, i)).map((f): Cell[] => [sem, f, ...conPorcentajes(celdas(porFecha.get(f)))]);
    const enCurso = lunes === weekStart(todayISO());
    semanas.push([enCurso ? `${sem} (en curso)` : sem, `${fmtDay(lunes)} - ${fmtDay(addDays(lunes, 6))}`, ...totales(filas, colsDia).slice(2), ...(clearing ? [clearing.valor(lunes)] : [])]);
    dias.push(...filas);
  }
  const pie = (rows: Cell[][], kinds: ColKind[]): Cell[] => ["Total", ...totales(rows, kinds).slice(1)];

  const headSemana = conGuias("SEM", "DEL / AL");
  if (clearing) headSemana[0].push({ ...clearing.head, rowSpan: head.length });

  return generarExcelTablas([
    { nombre: "Por semana", head: headSemana, cols: colsSemana, rows: semanas, footer: semanas.length > 1 ? sinPorcentajes(pie(semanas, colsSemana), colsSemana) : undefined, fijas: 2 },
    { nombre: "Por día", head: conGuias("SEM", "FECHA"), cols: colsDia, rows: dias, footer: pie(dias, colsDia), fijas: 2 },
  ]);
}

/** "Indicadores_RV_2026_S50.xlsx", or "Indicadores_RV_2026_S47_a_2026_S50.xlsx" for several weeks. */
function nombreExcel(from: ISODate, to: ISODate): string {
  const [a, b] = [from, to].map((f) => `${anioSemana(f)}_S${String(semNumber(f)).padStart(2, "0")}`);
  return `Indicadores_RV_${a === b ? a : `${a}_a_${b}`}.xlsx`;
}

function DescargarIndicadores({ data, clearing, from, to }: { data: IndicadorDay[]; clearing?: ColumnaSemana; from: ISODate; to: ISODate }) {
  const [estado, setEstado] = useState<{ bajando: boolean; error?: string }>({ bajando: false });

  async function descargar() {
    setEstado({ bajando: true });
    try {
      guardarArchivo(await excelIndicadores(data, clearing, from, to), nombreExcel(from, to));
      setEstado({ bajando: false });
    } catch (err) {
      setEstado({ bajando: false, error: err instanceof Error ? err.message : "No pudimos generar el archivo." });
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-end gap-3">
      {estado.error && (
        <p role="alert" className="text-xs text-red-700">
          No se pudo descargar: {estado.error}
        </p>
      )}
      <button
        type="button"
        title="Descargar en Excel las semanas mostradas, por semana y por día"
        disabled={estado.bajando}
        onClick={descargar}
        className="rounded bg-sem px-2.5 py-1 text-sm font-medium text-white hover:bg-sem/90 disabled:cursor-wait disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sem"
      >
        <span aria-hidden="true">⬇</span> {estado.bajando ? "Preparando el Excel…" : "Descargar Excel"}
      </button>
    </div>
  );
}

/** Virtual top-ups split between COSAC and the corredores complementarios. Read-only: it has no abonos. */
export function RvIndicadores({ from, to }: { from: ISODate; to: ISODate }) {
  const { data, loading, error, retry } = useWeekData(fetchRvIndicadores, from, to);
  const clr = useWeekData(fetchClearing, from, to);
  // If it fails, the column is left out (screen and Excel): empty cells would look like weeks without clearing
  const clearing = clr.error ? undefined : columnaClearing(clr.data);
  const vacio = data.length === 0 && clr.data.length === 0;

  return (
    <div className="space-y-5">
      <ApiStatus
        fuentes={[
          { que: "los indicadores", error, reintentar: retry },
          { que: "el clearing", error: clr.error, reintentar: clr.retry },
        ]}
      />
      {!error && (
        <Atenuado loading={loading || clr.loading}>
          <div className="space-y-2">
            {!vacio && <DescargarIndicadores data={data} clearing={clearing} from={from} to={to} />}
            <WeeklyTables
              from={from}
              to={to}
              head={head}
              cols={cols}
              empty={vacio}
              columnaSemana={clearing}
              cellsFor={(f) => celdas(data.find((d) => d.fecha === f))}
              completar={conPorcentajes}
            />
          </div>
        </Atenuado>
      )}
    </div>
  );
}
