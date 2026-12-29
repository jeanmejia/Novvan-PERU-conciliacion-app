import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { fmtDay, fmtMoney, fmtNum, round2, sum } from '../lib/utils';

export type Cell = number | string | null;
/**
 * `total` is a money total shown with "S/" (e.g. ABONOS); `moneyBold` too, in bold (TOTAL SISTEMA).
 * `diff` is a money amount drawn with its own cell (see renderCell).
 * `pct` is a percentage (84.2 -> "84%"), `pctBold` in bold; it is not added up in the totals (see WeeklyTables.completar).
 */
export type ColKind = 'date' | 'shortDate' | 'text' | 'qty' | 'money' | 'moneyBold' | 'total' | 'diff' | 'pct' | 'pctBold';
export interface HeadCell {
  label: string;
  className: string; // fondo + color de texto
  colSpan?: number;
  rowSpan?: number;
}

export const cantMonto = (className: string): HeadCell[] => [
  { label: 'CANT', className },
  { label: 'MONTO', className },
];
export const pairs = (n: number): ColKind[] =>
  Array.from({ length: n }, (): ColKind[] => ['qty', 'money']).flat();

const isMoney = (k: ColKind) => k === 'money' || k === 'moneyBold' || k === 'total' || k === 'diff';
const isPct = (k: ColKind) => k === 'pct' || k === 'pctBold';
const isAmount = (k: ColKind) => k === 'qty' || isMoney(k);

/** `enTotal`: the cell is in the totals row, so a money amount carries "S/". */
function show(kind: ColKind, v: Cell, enTotal = false): ReactNode {
  if (v === null) return isAmount(kind) || isPct(kind) ? '-' : '';
  if (typeof v === 'string') return kind === 'date' || kind === 'shortDate' ? fmtDay(v) : v;
  if (kind === 'qty') return v.toLocaleString('en-US');
  if (isPct(kind)) return `${Math.round(v)}%`;
  if (isMoney(kind)) return enTotal || kind === 'moneyBold' || kind === 'total' || kind === 'diff' ? fmtMoney(v) : fmtNum(v);
  return v;
}

/** Fila de totales: suma cada columna de cantidades y montos. */
export function totalsRow(label: string, rows: Cell[][], cols: ColKind[]): Cell[] {
  return cols.map((k, i) => {
    if (i === 0) return label;
    if (!isAmount(k)) return null;
    const vals = rows.map((r) => r[i]).filter((v): v is number => typeof v === 'number');
    return k === 'qty' && !vals.length ? null : round2(sum(vals));
  });
}

const align = (k: ColKind) => (isMoney(k) ? 'text-right' : 'text-center');
const weight = (k: ColKind) => (k === 'date' || k === 'moneyBold' || k === 'pctBold' ? 'font-bold' : '');
// Compact text and padding (11px on laptops, 12px from 1536px), so the wide tables (up to 20 columns) fit inside the page margins.
// Right and bottom borders only (the table draws the top and left ones): with separate borders,
// the sticky header and first column keep their lines while scrolling.
const borde = 'border-b border-r border-slate-400 px-1 py-1 text-[11px] leading-4 2xl:text-xs tabular-nums';
const cell = `${borde} whitespace-nowrap`;
/** Headers may wrap (whitespace-nowrap would win over whitespace-normal by CSS order, so it is left out). */
const cabecera = `${borde} whitespace-normal`;
/** Sticky first column; needs an opaque background so the scrolled cells do not show through. */
const fija = 'sticky left-0';

interface Props {
  headRows: HeadCell[][];
  cols: ColKind[];
  rows: Cell[][];
  footer?: Cell[];
  /** Hace clicables las filas del cuerpo (mouse y teclado). */
  onRowClick?: (rowIndex: number) => void;
  /** Índice de la fila resaltada como seleccionada. */
  activeRow?: number;
  /** Custom content for a body cell; return undefined to use the default formatting. */
  renderCell?: (rowIndex: number, colIndex: number, value: Cell) => ReactNode | undefined;
  /** true (default): the table takes the whole width. false: natural width, centered (small tables). */
  fill?: boolean;
}

/**
 * Table with grouped headers. The header, the totals row and the first column stay in place
 * when the table scrolls (long tables scroll inside a box that fits below the fixed page header).
 */
/** Smallest scale used to fit a table in its box: below it the text gets hard to read, so the rest scrolls. */
const ESCALA_MINIMA = 0.85;

/**
 * Shrinks the table just enough to fit its box when it is a little wider (e.g. 20 columns on a laptop),
 * so it shows whole instead of scrolling sideways. Runs after every render (the data changes the width)
 * and when the box is resized.
 */
function useAjusteAncho() {
  const caja = useRef<HTMLDivElement>(null);
  const tabla = useRef<HTMLTableElement>(null);

  useLayoutEffect(() => {
    const c = caja.current;
    const t = tabla.current;
    if (!c || !t) return;
    const ajustar = () => {
      t.style.zoom = '1'; // measure the natural width
      const natural = t.getBoundingClientRect().width;
      if (natural <= c.clientWidth) return;
      // 1px of room: fractional widths could still round over the edge
      let escala = Math.max((c.clientWidth - 1) / natural, ESCALA_MINIMA);
      t.style.zoom = String(escala);
      // Text does not shrink exactly in proportion (it rounds): correct what is left, at most twice
      for (let i = 0; i < 2 && escala > ESCALA_MINIMA && c.scrollWidth > c.clientWidth; i++) {
        escala = Math.max(escala * ((c.clientWidth - 1) / c.scrollWidth), ESCALA_MINIMA);
        t.style.zoom = String(escala);
      }
    };
    ajustar();
    // Only a change of width matters: zooming changes the box height, which must not trigger it again
    let ancho = c.clientWidth;
    const ro = new ResizeObserver(() => {
      if (c.clientWidth === ancho) return;
      ancho = c.clientWidth;
      ajustar();
    });
    ro.observe(c);
    return () => ro.disconnect();
  });

  return { caja, tabla };
}

export function GroupedTable({ headRows, cols, rows, footer, onRowClick, activeRow, renderCell, fill = true }: Props) {
  const click = onRowClick;
  const { caja, tabla } = useAjusteAncho();

  return (
    <div ref={caja} className="max-h-[calc(100vh-10rem)] overflow-auto">
      <table ref={tabla} className={`border-separate border-spacing-0 border-l border-t border-slate-400 bg-white ${fill ? 'w-full' : 'mx-auto'}`}>
        <thead className="sticky top-0 z-20">
          {headRows.map((row, r) => (
            <tr key={r}>
              {row.map((h, i) => (
                <th
                  key={i}
                  colSpan={h.colSpan}
                  rowSpan={h.rowSpan}
                  className={`${cabecera} text-center font-bold ${h.className} ${r === 0 && i === 0 ? `${fija} z-30` : ''}`}
                >
                  {h.label}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <tbody>
          {rows.map((row, r) => {
            const activa = r === activeRow;
            return (
              <tr
                key={r}
                onClick={click ? () => click(r) : undefined}
                onKeyDown={
                  click
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          click(r);
                        }
                      }
                    : undefined
                }
                tabIndex={click ? 0 : undefined}
                aria-current={activa ? 'true' : undefined}
                className={
                  click
                    ? `group cursor-pointer hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sem ${
                        activa ? 'bg-sem/10' : ''
                      }`
                    : undefined
                }
              >
                {row.map((v, i) => (
                  <td
                    key={i}
                    className={`${cell} ${align(cols[i])} ${weight(cols[i])} ${
                      // Opaque equivalents of the row colors (bg-sem/10 over white = #eaeef5)
                      i === 0 ? `${fija} z-10 ${activa ? 'bg-[#eaeef5]' : 'bg-white'} ${click ? 'group-hover:bg-slate-100' : ''}` : ''
                    }`}
                  >
                    {renderCell?.(r, i, v) ?? show(cols[i], v)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
        {footer && (
          <tfoot className="sticky bottom-0 z-20">
            <tr className="bg-slate-100 font-bold">
              {footer.map((v, i) => (
                <td key={i} className={`${cell} ${align(cols[i])} ${i === 0 ? `${fija} z-30 bg-slate-100` : ''}`}>
                  {show(i === 0 ? 'text' : cols[i], v, true)}
                </td>
              ))}
            </tr>
          </tfoot>
        )}
      </table>
    </div>
  );
}
