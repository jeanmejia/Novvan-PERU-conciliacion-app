import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { fmtEje, marcasEje, total, type SemanaVenta, type Serie, type Ventas } from '../lib/tendencias';
import { addDays, fmtMoney, fmtShort } from '../lib/utils';
import type { ISODate } from '../types';

const REJILLA = '#e7e7e7';
const EJE = '#c2c2c2';
const TEXTO = 'fill-slate-600 text-[11px]';
const M = { izq: 56, der: 16 };

/** Width in px of the chart box, so the SVG is drawn at its real size and the text does not scale. */
function useAncho() {
  const ref = useRef<HTMLDivElement>(null);
  const [ancho, setAncho] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const medir = () => setAncho(el.clientWidth);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return { ref, ancho };
}

/** One readout with every series at the position pointed at. */
function Lectura({ titulo, series, ventas, nota, x, ancho }: { titulo: string; series: Serie[]; ventas: { valor: number | null; aviso?: string }[]; nota?: string; x: number; ancho: number }) {
  const suma = total(ventas.map((v) => v.valor));
  return (
    <div
      role="status"
      className="pointer-events-none absolute top-0 z-10 w-64 rounded border border-slate-300 bg-white p-2.5 text-xs shadow-lg"
      // On the side with room, so it never covers the position pointed at
      style={x > ancho / 2 ? { right: ancho - x + 14 } : { left: x + 14 }}
    >
      <p className="mb-1.5 font-semibold">{titulo}</p>
      {series.map((a, i) => (
        <p key={a.id} className="flex items-baseline gap-2 leading-5">
          <span className="h-0.5 w-3 self-center" style={{ background: a.color }} />
          <span className="text-slate-600">{a.nombre}</span>
          <span className="ml-auto text-right font-semibold tabular-nums">
            {ventas[i].valor === null ? '' : fmtMoney(ventas[i].valor!)}
            {ventas[i].aviso && <span className="block text-[11px] font-normal leading-4 text-red-700">{ventas[i].aviso}</span>}
          </span>
        </p>
      ))}
      {series.length > 1 && suma !== null && (
        <p className="mt-1 flex border-t border-slate-200 pt-1">
          <span className="text-slate-600">Total</span>
          <span className="ml-auto font-semibold tabular-nums">{fmtMoney(suma)}</span>
        </p>
      )}
      {nota && <p className="mt-1 text-slate-600">{nota}</p>}
    </div>
  );
}

interface LienzoProps {
  /** Description for screen readers. */
  etiqueta: string;
  alto: number;
  n: number;
  /** Center in px of position i, for a given width. */
  centro: (i: number, ancho: number) => number;
  dibujar: (ancho: number, activo: number | null) => ReactNode;
  lectura: (i: number) => Omit<Parameters<typeof Lectura>[0], 'x' | 'ancho'>;
}

/** Drawing area with its readout: follows the pointer, and the arrow keys when focused. */
function Lienzo({ etiqueta, alto, n, centro, dibujar, lectura }: LienzoProps) {
  const { ref, ancho } = useAncho();
  const [elegido, setActivo] = useState<number | null>(null);
  const activo = elegido !== null && elegido < n ? elegido : null; // the range may have become shorter

  const alMover = (e: PointerEvent) => {
    const x = e.clientX - ref.current!.getBoundingClientRect().left;
    let cerca = 0;
    for (let i = 1; i < n; i++) if (Math.abs(centro(i, ancho) - x) < Math.abs(centro(cerca, ancho) - x)) cerca = i;
    setActivo(cerca);
  };
  const alTeclear = (e: KeyboardEvent) => {
    const paso = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (e.key === 'Escape') setActivo(null);
    if (!paso) return;
    e.preventDefault();
    setActivo(activo === null ? (paso > 0 ? 0 : n - 1) : Math.min(n - 1, Math.max(0, activo + paso)));
  };

  return (
    <div
      ref={ref}
      tabIndex={0}
      role="group"
      aria-label={`${etiqueta} Usa las flechas izquierda y derecha para leer los valores.`}
      className="relative focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sem"
      style={{ height: alto }}
      onPointerMove={alMover}
      onPointerDown={alMover}
      onPointerLeave={() => setActivo(null)}
      onBlur={() => setActivo(null)}
      onKeyDown={alTeclear}
    >
      {ancho > 0 && (
        <svg width={ancho} height={alto} aria-hidden="true" className="block">
          {dibujar(ancho, activo)}
        </svg>
      )}
      {activo !== null && <Lectura {...lectura(activo)} x={centro(activo, ancho)} ancho={ancho} />}
    </div>
  );
}

/** Horizontal grid lines with their amounts. */
function Rejilla({ marcas, y, ancho }: { marcas: number[]; y: (v: number) => number; ancho: number }) {
  return (
    <>
      {marcas.map((v) => (
        <g key={v}>
          <line x1={M.izq} x2={ancho - M.der} y1={y(v)} y2={y(v)} stroke={v === 0 ? EJE : REJILLA} />
          <text x={M.izq - 8} y={y(v) + 4} textAnchor="end" className={`${TEXTO} tabular-nums`}>
            {fmtEje(v, marcas[marcas.length - 1])}
          </text>
        </g>
      ))}
    </>
  );
}

const maximo = (filas: { ventas: Ventas }[]) => Math.max(0, ...filas.flatMap((f) => f.ventas.map((v) => v ?? 0)));

interface SemanalProps {
  /** Description for screen readers: "Venta semanal por área". */
  etiqueta: string;
  series: Serie[];
  semanas: SemanaVenta[];
  /** Weeks searched, highlighted. */
  from: ISODate;
  to: ISODate;
  /** Extra line of the readout. */
  nota?: (s: SemanaVenta) => string | undefined;
}

const tituloSemana = (s: SemanaVenta) => `SEM ${s.sem} · ${fmtShort(s.lunes).slice(0, 5)} al ${fmtShort(addDays(s.lunes, 6))}`;
const EN_CURSO = 'Semana en curso: montos parciales.';

/** Background and axis of a weekly chart: the weeks searched, the week numbers and the position pointed at. */
function EjeSemanas({ semanas, from, to, ancho, arriba, base, activo }: Pick<SemanalProps, 'semanas' | 'from' | 'to'> & { ancho: number; arriba: number; base: number; activo: number | null }) {
  const paso = (ancho - M.izq - M.der) / semanas.length;
  const centro = (i: number) => M.izq + paso * (i + 0.5);
  const buscadas = semanas.flatMap((s, i) => (s.lunes >= from && s.lunes <= to ? [i] : []));
  const cada = Math.max(1, Math.ceil(34 / paso)); // weeks between two labels, so they do not touch
  return (
    <>
      {buscadas.length > 0 && <rect x={M.izq + paso * buscadas[0]} y={arriba} width={paso * buscadas.length} height={base - arriba} className="fill-sem/10" />}
      {semanas.map((s, i) =>
        i % cada === 0 ? (
          <text key={s.lunes} x={centro(i)} y={base + 16} textAnchor="middle" className={`${TEXTO} tabular-nums`}>
            {s.sem}
          </text>
        ) : null,
      )}
      <text x={M.izq + (ancho - M.izq - M.der) / 2} y={base + 34} textAnchor="middle" className={TEXTO}>
        Semana (SEM)
      </text>
      {activo !== null && <line x1={centro(activo)} x2={centro(activo)} y1={arriba} y2={base} stroke="#64748b" />}
    </>
  );
}

/** Amounts per week, a line per series. Weeks with days missing are drawn dashed and hollow: their drop is not real. */
export function LineasSemanales({ etiqueta, series, semanas, from, to, nota }: SemanalProps) {
  const alto = 320;
  const arriba = 12;
  const abajo = 40;
  const n = semanas.length;
  const marcas = marcasEje(maximo(semanas), 5);
  const y = (v: number) => alto - abajo - (v / marcas[marcas.length - 1]) * (alto - arriba - abajo);
  const paso = (ancho: number) => (ancho - M.izq - M.der) / n;
  const centro = (i: number, ancho: number) => M.izq + paso(ancho) * (i + 0.5);

  return (
    <Lienzo
      etiqueta={`${etiqueta}, SEM ${semanas[0].sem} a ${semanas[n - 1].sem}.`}
      alto={alto}
      n={n}
      centro={centro}
      lectura={(i) => {
        const s = semanas[i];
        return {
          titulo: tituloSemana(s),
          series,
          ventas: s.ventas.map((valor, a) => ({ valor, aviso: s.enCurso ? undefined : valor === null ? 'Sin datos' : s.parcial[a] ? 'Con días sin datos' : undefined })),
          nota: [s.enCurso && EN_CURSO, nota?.(s)].filter(Boolean).join(' ') || undefined,
        };
      }}
      dibujar={(ancho, activo) => {
        return (
          <>
            <EjeSemanas semanas={semanas} from={from} to={to} ancho={ancho} arriba={arriba} base={alto - abajo} activo={activo} />
            <Rejilla marcas={marcas} y={y} ancho={ancho} />
            {series.map((area, a) => (
              <g key={area.id} stroke={area.color} strokeWidth={2} strokeLinecap="round">
                {semanas.map((s, i) => {
                  const ant = semanas[i - 1];
                  const v = s.ventas[a];
                  const previo = ant?.ventas[a] ?? null;
                  if (v === null || previo === null) return null;
                  const parcial = s.parcial[a] || ant.parcial[a];
                  return <line key={s.lunes} x1={centro(i - 1, ancho)} y1={y(previo)} x2={centro(i, ancho)} y2={y(v)} strokeDasharray={parcial ? '3 5' : undefined} />;
                })}
                {semanas.map((s, i) => {
                  const v = s.ventas[a];
                  if (v === null || !(s.parcial[a] || i === activo)) return null;
                  return s.parcial[a] ? (
                    <circle key={s.lunes} cx={centro(i, ancho)} cy={y(v)} r={4} fill="#fff" />
                  ) : (
                    <circle key={s.lunes} cx={centro(i, ancho)} cy={y(v)} r={5} fill={area.color} stroke="#fff" />
                  );
                })}
              </g>
            ))}
          </>
        );
      }}
    />
  );
}

/** Bar with its top corners rounded and its base square. */
function barra(x: number, y: number, w: number, base: number): string {
  const r = Math.min(4, w / 2, base - y);
  return `M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${base}Z`;
}

/** Stripes of the time without data. */
function PatronSinDatos({ id }: { id: string }) {
  return (
    <defs>
      <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="6" height="6" fill="#fef2f2" />
        <line x1="0" y1="0" x2="0" y2="6" stroke="#fca5a5" strokeWidth="2" />
      </pattern>
    </defs>
  );
}

/** Amounts per week of a single series, with the weeks without data marked. */
export function BarrasSemanales({ etiqueta, series, semanas, from, to, nota }: SemanalProps) {
  const alto = 260;
  const arriba = 12;
  const base = alto - 40;
  const n = semanas.length;
  const marcas = marcasEje(maximo(semanas), 4);
  const y = (v: number) => base - (v / marcas[marcas.length - 1]) * (base - arriba);
  const paso = (ancho: number) => (ancho - M.izq - M.der) / n;
  const centro = (i: number, ancho: number) => M.izq + paso(ancho) * (i + 0.5);

  return (
    <Lienzo
      etiqueta={`${etiqueta}, SEM ${semanas[0].sem} a ${semanas[n - 1].sem}.`}
      alto={alto}
      n={n}
      centro={centro}
      lectura={(i) => {
        const s = semanas[i];
        return {
          titulo: tituloSemana(s),
          series,
          ventas: s.ventas.map((valor) => ({ valor, aviso: valor === null && !s.enCurso ? 'Sin datos' : undefined })),
          nota: nota?.(s),
        };
      }}
      dibujar={(ancho, activo) => {
        const p = paso(ancho);
        const w = Math.min(24, Math.max(2, p - 2));
        return (
          <>
            <PatronSinDatos id="semana-sin-datos" />
            <EjeSemanas semanas={semanas} from={from} to={to} ancho={ancho} arriba={arriba} base={base} activo={activo} />
            <Rejilla marcas={marcas} y={y} ancho={ancho} />
            {semanas.map((s, i) => {
              const v = s.ventas[0];
              if (v !== null) return <path key={s.lunes} d={barra(centro(i, ancho) - w / 2, y(v), w, base)} fill={series[0].color} />;
              return s.enCurso ? null : <rect key={s.lunes} x={M.izq + p * i + 1} y={arriba} width={p - 2} height={base - arriba} fill="url(#semana-sin-datos)" />;
            })}
          </>
        );
      }}
    />
  );
}
