import { useState, type ReactNode } from 'react';
import { addDays, fmtShort, semNumber } from '../lib/utils';
import type { ISODate } from '../types';
import { GroupedTable, totalsRow, type Cell, type ColKind, type HeadCell } from './GroupedTable';

/** Columns shown only in the weekly table, after the data columns (e.g. ABONOS and DIFERENCIA). */
export interface WeekExtra {
  /** One header per column; they span every header row. */
  head: HeadCell[];
  cols: ColKind[];
  /** Values of the week starting on `monday`. */
  cells: (monday: ISODate) => Cell[];
  /** Custom content of an extra cell; undefined = default formatting. */
  render?: (monday: ISODate, extraIndex: number, value: Cell) => ReactNode | undefined;
}

interface Props {
  from: ISODate; // Monday of the oldest week
  to: ISODate; // Sunday of the newest week
  /** Header rows of the data columns only: SEM/DEL/AL and FECHA are added here. */
  head: HeadCell[][];
  /** Kinds of the data columns only. */
  cols: ColKind[];
  /** Data cells of one day; null where there is no data. */
  cellsFor: (fecha: ISODate) => Cell[];
  /** Class of the SEM/DEL/AL and FECHA headers. */
  leadClass?: string;
  /** True when the period has no data at all: shows a message instead of the tables. */
  empty?: boolean;
  weekExtra?: WeekExtra;
  /** Content between the weekly table and the day detail. */
  afterWeeks?: ReactNode;
}

const LEAD = 3; // SEM, DEL, AL

/** Weekly table plus the day-by-day detail of the week the user opens (same as Resumen). */
export function WeeklyTables({ from, to, head, cols, cellsFor, leadClass = 'bg-white text-slate-900', empty, weekExtra, afterWeeks }: Props) {
  const [selected, setSelected] = useState<ISODate | null>(null); // Monday of the week opened
  if (empty) return <p className="text-sm text-slate-600">No hay información para las semanas seleccionadas.</p>;

  const span = (h: HeadCell): HeadCell => ({ ...h, rowSpan: head.length });
  const lead = (label: string) => span({ label, className: leadClass });
  const extraHead = (weekExtra?.head ?? []).map(span);
  const weekHead = [[lead('SEM'), lead('DEL'), lead('AL'), ...head[0], ...extraHead], ...head.slice(1)];
  const dayHead = [[lead('FECHA'), ...head[0]], ...head.slice(1)];
  const weekCols: ColKind[] = ['text', 'shortDate', 'shortDate', ...cols, ...(weekExtra?.cols ?? [])];
  const dayCols: ColKind[] = ['date', ...cols];

  const weeks: { del: ISODate; al: ISODate; days: Cell[][]; row: Cell[] }[] = [];
  for (let monday = from; monday <= to; monday = addDays(monday, 7)) {
    const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map((f) => [f, ...cellsFor(f)]);
    // A week's values are the sums of its days (the label slot is dropped)
    const sums = totalsRow('', days, dayCols).slice(1);
    const extra = weekExtra?.cells(monday) ?? [];
    weeks.push({ del: monday, al: addDays(monday, 6), days, row: [String(semNumber(monday)), monday, addDays(monday, 6), ...sums, ...extra] });
  }

  // With a single week the detail opens by itself; with several, the user picks one
  const week = weeks.find((w) => w.del === selected) ?? (weeks.length === 1 ? weeks[0] : undefined);
  const weekRows = weeks.map((w) => w.row);
  const firstExtra = LEAD + cols.length;
  const render = weekExtra?.render;

  return (
    <div className="space-y-5">
      <section className="space-y-3">
        <p className="text-center text-sm text-slate-600">Haz clic en una semana para ver su detalle por día.</p>
        <GroupedTable
          headRows={weekHead}
          cols={weekCols}
          rows={weekRows}
          footer={weekRows.length > 1 ? totalsRow('Total', weekRows, weekCols) : undefined}
          onRowClick={(i) => setSelected(weeks[i].del)}
          activeRow={week ? weeks.indexOf(week) : undefined}
          renderCell={render ? (r, c, v) => (c >= firstExtra ? render(weeks[r].del, c - firstExtra, v) : undefined) : undefined}
        />
      </section>
      {afterWeeks}
      {week && (
        <section className="space-y-3">
          <h2 className="text-center text-sm font-semibold">
            DETALLE POR DÍA · SEM {semNumber(week.del)}: {fmtShort(week.del)} AL {fmtShort(week.al)}
          </h2>
          <GroupedTable headRows={dayHead} cols={dayCols} rows={week.days} footer={totalsRow('Total semana', week.days, dayCols)} />
        </section>
      )}
    </div>
  );
}
