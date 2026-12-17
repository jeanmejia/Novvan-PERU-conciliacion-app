import type { ReactNode } from 'react';
import { fetchAbonosEntidad, fetchResumenAbonos, type AbonoEntidad, type AbonoTipo } from '../api/abonos';
import { useWeekData } from '../hooks/useWeekData';
import { ABONOS } from '../lib/abonosConfig';
import { addDays, fmtDay, fmtMoney, round2, semNumber, todayISO, weekStart } from '../lib/utils';
import type { ISODate } from '../types';
import { DescargarAbonos } from './DescargarAbonos';
import { Punto } from './EstadoPunto';
import { GroupedTable, type Cell, type ColKind, type HeadCell } from './GroupedTable';
import type { DetalleExtra } from './WeeklyTables';

/** Amount per entity key (CLAVE_APP, or the tab in the Resumen). */
export type PorEntidad = Record<string, number>;

/** DIFERENCIA = abonos − venta del sistema: positive means more was paid in than was sold. */
const diferencia = (sistema: number, abonos: number) => round2(abonos - sistema);
/** Differences up to one cent are rounding, not a real difference. */
const TOLERANCIA = 0.01;
const cuadra = (d: number) => Math.abs(d) <= TOLERANCIA + 1e-9;
const total = (p: PorEntidad) => round2(Object.values(p).reduce((a, b) => a + b, 0));
export const sumar = (acc: PorEntidad, k: string, v: number) => {
  acc[k] = round2((acc[k] ?? 0) + v);
};

/** True for the week that has not ended yet: its sales and abonos are still partial. */
export const enCurso = (monday: ISODate) => monday === weekStart(todayISO());

/**
 * State of one week, shared by the indicators, the week marks of the table and the tab lights:
 * ok = matches, pendiente = no abonos uploaded, diferencia = abonos missing (negative difference),
 * demas = more was paid in than sold (positive difference),
 * curso = the week is still running, so a missing upload or a difference is expected.
 */
export type Estado = 'ok' | 'pendiente' | 'diferencia' | 'demas' | 'curso';

export function estadoSemana(monday: ISODate, sistema: number, abonos: number | null): Estado {
  if (abonos !== null && cuadra(diferencia(sistema, abonos))) return 'ok';
  if (enCurso(monday)) return 'curso';
  if (abonos === null) return 'pendiente';
  return diferencia(sistema, abonos) > 0 ? 'demas' : 'diferencia';
}

/** From least to most serious: a surplus needs a look, missing abonos need action. */
const GRAVEDAD: Estado[] = ['ok', 'curso', 'demas', 'pendiente', 'diferencia'];
/** The most serious state of several (the Resumen light sums up the three tabs). */
export const peorEstado = (es: Estado[]): Estado => es.reduce((a, b) => (GRAVEDAD.indexOf(b) > GRAVEDAD.indexOf(a) ? b : a), 'ok');

/** What useComparacionAbonos compares: the entities of one tab, or the tabs in the Resumen. */
export interface Comparacion {
  /** Tab whose abonos are compared; none in the Resumen (it has no file of its own to download). */
  tipo?: AbonoTipo;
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
  tipo,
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
      { clave: 'OB', nombre: ABONOS.OB.pestana },
      { clave: 'RED', nombre: ABONOS.RED.pestana },
      { clave: 'RVB', nombre: ABONOS.RVB.pestana },
    ],
    porCarga: true,
  },
};

type Entidad = Comparacion['entidades'][number];

/**
 * Compares the system sales of each week with the uploaded abonos.
 * Returns the indicators of a week, the state mark of each week of the table and the per-entity breakdown.
 *
 * @param porDia system amount of one day per entity key (the `clave` of cfg.entidades)
 */
export function useComparacionAbonos<T extends { fecha: ISODate }>(
  cfg: Comparacion,
  from: ISODate,
  to: ISODate,
  ventas: T[],
  porDia: (d: T) => PorEntidad,
  opciones: {
    /** Changes after an upload or a void: reloads the abonos. */
    refresh?: number;
    /** Offers "Subir abonos" for a week without abonos (tabs with their own upload). */
    onSubir?: (monday: ISODate) => void;
    /** Resumen: goes to the tab of an entity (its clave) on that week. */
    onIr?: (clave: string, monday: ISODate) => void;
  } = {},
) {
  const abonos = useWeekData(cfg.fetcher, from, to, opciones.refresh);
  const { onSubir, onIr } = opciones;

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

  /** Entities without an upload that week (only when cfg.porCarga). */
  const faltan = (a: PorEntidad | null): Entidad[] => (cfg.porCarga ? cfg.entidades.filter((e) => !a || !(e.clave in a)) : []);

  /**
   * State of a week. When each entity has its own upload (Resumen), the most serious state of the entities:
   * a surplus in one tab must not hide what is missing in another.
   */
  const estado = (monday: ISODate): Estado => {
    const a = abonosSemana(monday);
    const s = sistemaSemana(monday);
    if (!cfg.porCarga) return estadoSemana(monday, total(s), a ? total(a) : null);
    return peorEstado(cfg.entidades.map((e) => estadoSemana(monday, s[e.clave] ?? 0, a && e.clave in a ? a[e.clave] : null)));
  };

  /** Entities with abonos missing that week (only when cfg.porCarga), to say where. */
  const cortas = (monday: ISODate): Entidad[] => {
    const a = abonosSemana(monday);
    const s = sistemaSemana(monday);
    return cfg.porCarga && a ? cfg.entidades.filter((e) => e.clave in a && estadoSemana(monday, s[e.clave] ?? 0, a[e.clave]) === 'diferencia') : [];
  };

  /** State badge next to the week number of the weekly table, so the problems show without opening each week. */
  const marca = (monday: ISODate): ReactNode => (abonos.loading || abonos.error ? null : <Punto estado={estado(monday)} monday={monday} />);

  // Second view of the week detail: system vs abonos per entity
  const detalle: DetalleExtra = {
    label: `POR ${cfg.singular.toUpperCase()}`,
    render: (monday) => {
      if (abonos.error) return <p className="text-center text-sm text-slate-600">No pudimos cargar los abonos de esta semana.</p>;
      const a = abonosSemana(monday);
      if (!a) {
        return (
          <p className="text-center text-sm text-slate-600">
            Esta semana todavía no tiene abonos subidos.{' '}
            {onSubir && <AccionEnlace onClick={() => onSubir(monday)} icono="⬆" texto="Subir abonos" />}
          </p>
        );
      }
      return (
        <DesgloseDiferencias
          cfg={cfg}
          sistema={sistemaSemana(monday)}
          abonos={a}
          parcial={enCurso(monday)}
          onIr={onIr && ((clave) => onIr(clave, monday))}
        />
      );
    },
  };

  // Indicators of one week: the one opened in the weekly table, or else the one searched (the newest)
  const buscada = addDays(to, -6);
  const kpis = (monday: ISODate) => {
    const a = abonosSemana(monday);
    // The file of the week, or its upload if there is none yet (tabs only: the Resumen has no file of its own)
    let accion: ReactNode;
    if (abonos.error) accion = undefined; // unknown whether the week has abonos: offer neither
    else if (a && cfg.tipo) accion = <DescargarAbonos key={monday} tipo={cfg.tipo} monday={monday} />;
    else if (!a && onSubir) accion = <AccionEnlace onClick={() => onSubir(monday)} icono="⬆" texto="Subir abonos" />;
    return (
      <Indicadores
        varias={from !== buscada}
        buscada={monday === buscada}
        monday={monday}
        sistema={total(sistemaSemana(monday))}
        abonos={a ? total(a) : null}
        estado={estado(monday)}
        pendientes={faltan(a)}
        cortas={cortas(monday)}
        onIr={onIr && ((clave) => onIr(clave, monday))}
        loading={abonos.loading}
        sinDatos={!!abonos.error}
        accion={accion}
      />
    );
  };

  return {
    detalle,
    kpis,
    marca,
    error: abonos.error,
    recargar: abonos.retry,
  };
}

/** Color of the DIFERENCIA indicator, the same as the week marks. */
const TONO: Record<Estado, string> = {
  ok: 'bg-green-50 text-green-800',
  diferencia: 'bg-red-50 text-red-800',
  demas: 'bg-sem/5 text-sem',
  pendiente: 'bg-amber-50 text-amber-800',
  curso: 'text-slate-700',
};

/** Icon of a difference: ▲ when more was paid in than sold, ⚠ when abonos are missing. */
const iconoDiferencia = (d: number) => (d > 0 ? '▲' : '⚠');

function Kpi({
  label,
  value,
  nota,
  className = 'text-slate-900',
  children,
}: {
  label: string;
  value: string;
  nota?: ReactNode;
  className?: string;
  /** Action next to the figure (the download or the upload of the abonos file). */
  children?: ReactNode;
}) {
  return (
    <div className={`min-w-0 px-4 py-2.5 ${className}`}>
      <p className="text-[11px] font-medium uppercase tracking-wide opacity-70">{label}</p>
      <div className="flex flex-wrap items-baseline gap-x-3">
        <p className="text-base font-semibold tabular-nums">{value}</p>
        {children && <div className="text-xs">{children}</div>}
      </div>
      {nota && <p className="text-xs leading-snug">{nota}</p>}
    </div>
  );
}

/** Three figures of the selected week: system sales, abonos and the difference with its state. */
function Indicadores({
  varias,
  buscada,
  monday,
  sistema,
  abonos,
  estado,
  pendientes,
  cortas,
  onIr,
  loading,
  sinDatos,
  accion,
}: {
  /** Several weeks on screen: says which one the figures belong to. */
  varias: boolean;
  /** The week is the one searched (not one opened in the table). */
  buscada: boolean;
  monday: ISODate;
  sistema: number;
  abonos: number | null;
  estado: Estado;
  /** Entities that have not uploaded their abonos (Resumen). */
  pendientes: Entidad[];
  /** Entities with abonos missing (Resumen): the total may hide them behind another one's surplus. */
  cortas: Entidad[];
  /** Resumen: goes to the tab of an entity. */
  onIr?: (clave: string) => void;
  loading: boolean;
  /** The abonos could not be loaded: their figures are unknown, not missing. */
  sinDatos: boolean;
  /** Download or upload of the week's abonos file, under the ABONOS figure. */
  accion?: ReactNode;
}) {
  const diff = abonos === null ? null : diferencia(sistema, abonos);
  // Icon from the state, amount from the totals (in the Resumen they can disagree: see cortas)
  const ICONO: Partial<Record<Estado, string>> = { diferencia: '⚠ ', demas: '▲ ' };
  const valor = estado === 'ok' ? '✓ Cuadra' : diff === null ? 'Sin abonos' : `${ICONO[estado] ?? ''}${fmtMoney(diff)}`;
  const NOTA: Record<Estado, string> = {
    ok: 'La venta y los abonos coinciden.',
    diferencia: 'Falta abonar.',
    demas: 'Se abonó de más.',
    pendiente: 'Todavía no se suben los abonos de esta semana.',
    curso: 'Parcial: la semana todavía no termina.',
  };
  /** "Falta subir: A, B." with each name leading to its tab. */
  const lista = (titulo: string, es: Entidad[]) => (
    <span className="block">
      {titulo}:{' '}
      {es.map((e, i) => (
        <span key={e.clave}>
          {i > 0 && ', '}
          {onIr ? (
            <button type="button" onClick={() => onIr(e.clave)} className="font-semibold underline hover:no-underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-sem">
              {e.nombre}
            </button>
          ) : (
            e.nombre
          )}
        </span>
      ))}
      .
    </span>
  );
  const nota: ReactNode =
    pendientes.length || cortas.length ? (
      <>
        {cortas.length > 0 && lista('Falta abonar en', cortas)}
        {pendientes.length > 0 && lista('Falta subir', pendientes)}
      </>
    ) : (
      NOTA[estado]
    );

  return (
    <section aria-label="Indicadores de la semana" className="space-y-1.5">
      {varias && (
        <h3 className="text-xs font-semibold text-slate-600">
          SEM {semNumber(monday)}: {fmtDay(monday)} al {fmtDay(addDays(monday, 6))}
          <span className="font-normal text-slate-500">{buscada ? ' · semana buscada' : ' · elegida en la tabla'}</span>
        </h3>
      )}
      <div className="grid divide-y divide-slate-200 overflow-hidden rounded-lg border border-slate-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        <Kpi label="VENTA DEL SISTEMA" value={fmtMoney(sistema)} />
        {sinDatos ? (
          <>
            <Kpi label="ABONOS" value="—" nota="No se pudieron cargar." />
            <Kpi label="DIFERENCIA" value="—" />
          </>
        ) : (
          <>
            <Kpi label="ABONOS" value={loading ? '…' : abonos === null ? 'Sin abonos' : fmtMoney(abonos)}>
              {!loading && accion}
            </Kpi>
            {loading ? <Kpi label="DIFERENCIA" value="…" /> : <Kpi label="DIFERENCIA" value={valor} nota={nota} className={TONO[estado]} />}
          </>
        )}
      </div>
    </section>
  );
}

/** Link-styled action ("⬆ Subir abonos", "Ver pestaña →"). */
function AccionEnlace({ onClick, texto, icono }: { onClick: () => void; texto: string; icono?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded px-1.5 py-0.5 text-sm font-medium text-sem underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-sem"
    >
      {icono && <span aria-hidden="true">{icono} </span>}
      {texto}
    </button>
  );
}

/** Difference with icon and text, not only color: "✓ Cuadra", "⚠ -S/ 500.00", "▲ S/ 500.00", "S/ 500.00 parcial" or "Sin abonos". */
function DiffCell({ value, parcial }: { value: number | null; /** Week still running: shown in gray without an icon. */ parcial?: boolean }) {
  if (value === null) return <span className="italic text-slate-500">Sin abonos</span>;
  const ok = cuadra(value);
  const enProceso = !ok && parcial;
  const content = enProceso ? (
    <>
      {fmtMoney(value)} <span className="text-xs font-normal">parcial</span>
    </>
  ) : (
    <>
      <span aria-hidden="true">{ok ? '✓' : iconoDiferencia(value)}</span> {ok ? 'Cuadra' : fmtMoney(value)}
    </>
  );
  // Matches: green. Positive (more was paid in): blue with ▲. Negative (missing abonos): red with ⚠.
  const color = ok ? 'text-green-700' : enProceso ? 'text-slate-600' : value > 0 ? 'text-sem' : 'text-red-700';
  return <span className={`font-semibold ${color}`}>{content}</span>;
}

const W = 'bg-white text-slate-900';
const desgloseCols: ColKind[] = ['text', 'total', 'total', 'diff'];

function DesgloseDiferencias({
  cfg,
  sistema,
  abonos,
  parcial,
  onIr,
}: {
  cfg: Comparacion;
  sistema: PorEntidad;
  abonos: PorEntidad;
  parcial: boolean;
  /** Resumen: the name of each tab leads to it. */
  onIr?: (clave: string) => void;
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
    return [e.nombre, s, a, diferencia(s, a)];
  });
  // Same DIFERENCIA as the indicators: all the abonos minus all the system sales
  const totalSistema = total(sistema);
  const totalAbonos = total(abonos);
  const footer: Cell[] = ['Total', totalSistema, totalAbonos, diferencia(totalSistema, totalAbonos)];

  return (
    <GroupedTable
      headRows={head}
      cols={desgloseCols}
      rows={rows}
      footer={footer}
      fill={false}
      renderCell={(r, c, v) => {
        if (c === 0 && onIr) {
          const e = cfg.entidades[r];
          return (
            <button
              type="button"
              title={`Ir a ${e.nombre}`}
              onClick={() => onIr(e.clave)}
              className="font-medium text-sem underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-sem"
            >
              {e.nombre} <span aria-hidden="true">→</span>
            </button>
          );
        }
        if (c === 2 && v === null) return <span className="text-slate-400">—</span>;
        return c === 3 ? <DiffCell value={v as number | null} parcial={parcial} /> : undefined;
      }}
    />
  );
}
