import { useState } from 'react';
import { fetchAbonosEntidad, fetchResumenAbonos, type AbonoEntidad, type AbonoTipo } from '../api/abonos';
import { useWeekData } from '../hooks/useWeekData';
import { ABONOS } from '../lib/abonosConfig';
import { addDays, fmtMoney, fmtShort, round2, semNumber } from '../lib/utils';
import type { ISODate } from '../types';
import { GroupedTable, type Cell, type ColKind, type HeadCell } from './GroupedTable';
import type { WeekExtra } from './WeeklyTables';

/** Amount per entity key (CLAVE_APP, or the tab in the Resumen). */
type PorEntidad = Record<string, number>;

/** Differences up to one cent are rounding, not a real difference. */
const TOLERANCIA = 0.01;
const cuadra = (d: number) => Math.abs(d) <= TOLERANCIA + 1e-9;
const total = (p: PorEntidad) => round2(Object.values(p).reduce((a, b) => a + b, 0));
const sumar = (acc: PorEntidad, k: string, v: number) => {
  acc[k] = round2((acc[k] ?? 0) + v);
};

/** What useComparacionAbonos compares: the entities of one tab, or the tabs in the Resumen. */
export interface Comparacion {
  /** Must be stable (module level): useWeekData reloads when it changes. */
  fetcher: (from: ISODate, to: ISODate, signal?: AbortSignal) => Promise<AbonoEntidad[]>;
  /** Header of the first column of the breakdown. */
  columna: string;
  /** "Diferencia por operador" */
  singular: string;
  entidades: { clave: string; nombre: string }[];
  /**
   * Every entity has its own upload (Resumen: one per tab), so an entity without abonos means
   * "not uploaded yet" and is flagged. In a tab, an entity missing from the file just got no abonos.
   */
  porCarga?: boolean;
}

const pestana = (tipo: AbonoTipo): Comparacion => ({
  fetcher: (f, t, s) => fetchAbonosEntidad(tipo, f, t, s),
  columna: ABONOS[tipo].columna,
  singular: ABONOS[tipo].singular,
  entidades: ABONOS[tipo].entidades,
});

export const COMPARACION: Record<AbonoTipo | 'RESUMEN', Comparacion> = {
  RED: pestana('RED'),
  RVB: pestana('RVB'),
  OB: pestana('OB'),
  RESUMEN: {
    fetcher: fetchResumenAbonos,
    columna: 'PESTAÑA',
    singular: 'pestaña',
    entidades: [
      { clave: 'OB', nombre: 'OPERADORES DE BUS' },
      { clave: 'RED', nombre: 'RED DE RECARGAS' },
      { clave: 'RVB', nombre: 'RECARGAS VIRTUALES (BANCOS)' },
    ],
    porCarga: true,
  },
};

/**
 * Compares the system sales of each week with the uploaded abonos.
 * Returns the ABONOS / DIFERENCIA columns for WeeklyTables and the per-entity breakdown.
 *
 * @param porDia system amount of one day per entity key (the `clave` of cfg.entidades)
 */
export function useComparacionAbonos<T extends { fecha: ISODate }>(
  cfg: Comparacion,
  from: ISODate,
  to: ISODate,
  ventas: T[],
  porDia: (d: T) => PorEntidad,
) {
  const abonos = useWeekData(cfg.fetcher, from, to);
  const [abierta, setAbierta] = useState<ISODate | null>(null); // Monday of the week whose breakdown is open

  /** Abonos of the week, or null if the week has no active upload. */
  const abonosSemana = (monday: ISODate): PorEntidad | null => {
    const rows = abonos.data.filter((a) => a.monday === monday);
    if (!rows.length) return null;
    const out: PorEntidad = {};
    rows.forEach((r) => sumar(out, r.clave, r.importe));
    return out;
  };

  const sistemaSemana = (monday: ISODate): PorEntidad => {
    const al = addDays(monday, 6);
    const out: PorEntidad = {};
    ventas
      .filter((d) => d.fecha >= monday && d.fecha <= al)
      .forEach((d) => Object.entries(porDia(d)).forEach(([k, v]) => sumar(out, k, v)));
    return out;
  };

  /** Names of the entities without an upload that week (only when cfg.porCarga). */
  const faltan = (a: PorEntidad) => (cfg.porCarga ? cfg.entidades.filter((e) => !(e.clave in a)).map((e) => e.nombre) : []);

  const weekExtra: WeekExtra = {
    head: [
      { label: 'ABONOS', className: 'bg-abono text-white' },
      { label: 'DIFERENCIA', className: 'bg-dif text-slate-900' },
    ],
    cols: ['money', 'diff'],
    cells: (monday) => {
      const a = abonosSemana(monday);
      if (!a) return [null, null];
      return [total(a), round2(total(sistemaSemana(monday)) - total(a))];
    },
    render: (monday, i, v) => {
      if (abonos.loading) return <span className="text-slate-400">…</span>;
      if (i === 0) return v === null ? <span className="text-slate-400">—</span> : undefined;
      const abierto = abierta === monday;
      const a = abonosSemana(monday);
      const pendientes = a ? faltan(a) : [];
      return (
        <>
          <DiffCell
            value={v as number | null}
            title={`Ver el detalle por ${cfg.singular}`}
            active={abierto}
            onClick={() => setAbierta(abierto ? null : monday)}
          />
          {pendientes.length > 0 && (
            <span className="block text-xs font-normal text-amber-700">Falta subir: {pendientes.join(', ')}</span>
          )}
        </>
      );
    },
  };

  const abonosAbierta = abierta ? abonosSemana(abierta) : null;
  const afterWeeks = (
    <>
      <p className="text-center text-xs text-slate-600">
        La diferencia es la venta del sistema menos lo abonado en la semana: si es positiva, falta abonar; si es negativa,
        se abonó de más. Haz clic en una diferencia para ver el detalle por {cfg.singular}.
        {cfg.porCarga && ' Mientras una pestaña no tenga abonos subidos, toda su venta se cuenta como diferencia.'}
      </p>
      {abierta && abonosAbierta && (
        <DesgloseDiferencias
          cfg={cfg}
          monday={abierta}
          sistema={sistemaSemana(abierta)}
          abonos={abonosAbierta}
          onClose={() => setAbierta(null)}
        />
      )}
    </>
  );

  return {
    weekExtra,
    afterWeeks,
    error: abonos.error,
    recargar: abonos.retry,
  };
}

interface DiffCellProps {
  value: number | null;
  /** Makes the cell a button (opens the breakdown). */
  onClick?: () => void;
  active?: boolean;
  title?: string;
}

/** Difference with icon and text, not only color: "✓ Cuadra", "⚠ S/.500.00" or "Sin abonos". */
function DiffCell({ value, onClick, active, title }: DiffCellProps) {
  if (value === null) return <span className="italic text-slate-500">Sin abonos</span>;
  const ok = cuadra(value);
  const content = (
    <>
      <span aria-hidden="true">{ok ? '✓' : '⚠'}</span> {ok ? 'Cuadra' : fmtMoney(value)}
    </>
  );
  const color = ok ? 'text-green-700' : 'text-red-700';
  if (!onClick) return <span className={`font-semibold ${color}`}>{content}</span>;

  return (
    <button
      type="button"
      title={title}
      aria-label={`${ok ? 'Cuadra' : `Diferencia ${fmtMoney(value)}`}. ${title ?? ''}`}
      aria-expanded={active}
      // The row is clickable too (opens the day detail): keep this click to the button
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      onKeyDown={(e) => e.stopPropagation()}
      className={`rounded px-1.5 py-0.5 font-semibold underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-sem ${color} ${
        active ? 'bg-slate-200' : ''
      }`}
    >
      {content}
    </button>
  );
}

const W = 'bg-white text-slate-900';
const desgloseCols: ColKind[] = ['text', 'money', 'money', 'diff'];

function DesgloseDiferencias({
  cfg,
  monday,
  sistema,
  abonos,
  onClose,
}: {
  cfg: Comparacion;
  monday: ISODate;
  sistema: PorEntidad;
  abonos: PorEntidad;
  onClose: () => void;
}) {
  const head: HeadCell[][] = [
    [
      { label: cfg.columna, className: W },
      { label: 'TOTAL SISTEMA', className: W },
      { label: 'ABONOS', className: 'bg-abono text-white' },
      { label: 'DIFERENCIA', className: 'bg-dif text-slate-900' },
    ],
  ];
  // Without its own upload (Resumen) an entity has no abonos to compare: ABONOS "—", DIFERENCIA "Sin abonos"
  const rows: Cell[][] = cfg.entidades.map((e) => {
    const s = sistema[e.clave] ?? 0;
    if (cfg.porCarga && !(e.clave in abonos)) return [e.nombre, s, null, null];
    const a = abonos[e.clave] ?? 0;
    return [e.nombre, s, a, round2(s - a)];
  });
  // Same DIFERENCIA as the week row: all the system sales minus all the abonos
  const totalSistema = total(sistema);
  const totalAbonos = total(abonos);
  const footer: Cell[] = ['Total', totalSistema, totalAbonos, round2(totalSistema - totalAbonos)];

  return (
    <section className="space-y-3 rounded border border-slate-300 bg-white p-4" aria-label={`Detalle por ${cfg.singular}`}>
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-sm font-semibold">
          Detalle por {cfg.singular} · SEM {semNumber(monday)}: {fmtShort(monday)} al {fmtShort(addDays(monday, 6))}
        </h2>
        <button
          type="button"
          onClick={onClose}
          className="rounded border border-slate-300 bg-white px-3 py-1 text-sm hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sem"
        >
          Cerrar
        </button>
      </div>
      <GroupedTable
        headRows={head}
        cols={desgloseCols}
        rows={rows}
        footer={footer}
        fill={false}
        renderCell={(_, c, v) => {
          if (c === 2 && v === null) return <span className="text-slate-400">—</span>;
          return c === 3 ? <DiffCell value={v as number | null} /> : undefined;
        }}
      />
    </section>
  );
}
