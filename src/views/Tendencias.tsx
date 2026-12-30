import type { ReactNode } from "react";
import { fetchClearing } from "../api/clearing";
import { fetchResumen } from "../api/resumen";
import { fetchRvIndicadores } from "../api/rvIndicadores";
import { ApiStatus } from "../components/ApiStatus";
import { Atenuado } from "../components/Atenuado";
import { BarrasSemanales, LineasSemanales } from "../components/Graficos";
import { GroupedTable, type Cell, type ColKind, type HeadCell } from "../components/GroupedTable";
import { useWeekData } from "../hooks/useWeekData";
import { AREAS, BILLETERAS, BILLETERAS_DESDE, CLEARING, clearingPorSemana, total, ventasPorDia, ventasPorSemana, type SemanaVenta, type Serie } from "../lib/tendencias";
import { addDays, anioSemana, fmtDay, lunesSemana, semanasDelAnio, semNumber, todayISO, weekStart } from "../lib/utils";
import type { ISODate } from "../types";

const th = (label: string): HeadCell => ({ label, className: "bg-white text-slate-900" });
const encabezado = (series: Serie[]): HeadCell[] => [...series.map((s) => th(s.nombre.toUpperCase())), th("TOTAL")];
const columnas = (series: Serie[]): ColKind[] => [...series.map((): ColKind => "money"), "moneyBold"];
const guiaSemana = (s: SemanaVenta): Cell[] => [String(s.sem), `${fmtDay(s.lunes)} - ${fmtDay(addDays(s.lunes, 6))}`];

/** Share of Yape in a week, from its amount and the total. */
const pctYape = (s: SemanaVenta): number | null => {
  const suma = total(s.ventas);
  return suma ? ((s.ventas[0] ?? 0) / suma) * 100 : null;
};

interface TarjetaProps {
  titulo: string;
  detalle: string;
  /** Meaning of the colors and marks. */
  claves?: ReactNode;
  /** The same figures in a table. */
  tabla: ReactNode;
  /** No data at all: a message instead of the chart. */
  vacio: boolean;
  children: ReactNode;
}

function Tarjeta({ titulo, detalle, claves, tabla, vacio, children }: TarjetaProps) {
  return (
    <section className="space-y-3 rounded border border-slate-300 bg-white p-4" aria-label={titulo}>
      <div>
        <h3 className="text-sm font-semibold">{titulo}</h3>
        <p className="text-xs text-slate-600">{vacio ? "No hay información para este periodo." : detalle}</p>
      </div>
      {!vacio && (
        <>
          {claves && <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-700">{claves}</div>}
          {children}
          <details className="text-xs">
            <summary className="cursor-pointer text-sem focus-visible:outline focus-visible:outline-2 focus-visible:outline-sem">Ver los datos en una tabla</summary>
            <div className="mt-2">{tabla}</div>
          </details>
        </>
      )}
    </section>
  );
}

function Clave({ marca, children }: { marca: ReactNode; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5">
      {marca}
      {children}
    </span>
  );
}

function ClavesLineas({ series }: { series: Serie[] }) {
  return (
    <>
      {series.map((s) => (
        <Clave key={s.id} marca={<span className="h-0.5 w-4" style={{ background: s.color }} />}>
          {s.nombre}
        </Clave>
      ))}
      <Clave marca={<span className="h-2.5 w-2.5 rounded-full border-2 border-slate-500 bg-white" />}>Semana incompleta: tiene días sin datos o está en curso</Clave>
    </>
  );
}

const marcaSinDatos = <span className="h-3 w-3 border border-red-300 bg-red-100" />;

/** Charts per week over the whole year; the weeks searched are highlighted. */
export function Tendencias({ from, to }: { from: ISODate; to: ISODate }) {
  const hoy = todayISO();
  // Year of the newest week searched, up to the week in progress
  const anio = anioSemana(to);
  const inicio = lunesSemana(anio, 1);
  const finAnio = addDays(lunesSemana(anio, semanasDelAnio(anio)), 6);
  const finActual = addDays(weekStart(hoy), 6);
  const fin = finAnio < finActual ? finAnio : finActual;
  const ventas = useWeekData(fetchResumen, inicio, fin);
  const indicadores = useWeekData(fetchRvIndicadores, inicio, fin);
  const clearing = useWeekData(fetchClearing, inicio, fin);

  const semanas = ventasPorSemana(ventasPorDia(ventas.data.flatMap((w) => w.days), AREAS, inicio, fin, hoy));
  const todasBilleteras = ventasPorSemana(ventasPorDia(indicadores.data, BILLETERAS, inicio, fin, hoy));
  const semanasBilleteras = todasBilleteras.filter((s) => s.lunes >= BILLETERAS_DESDE);
  const recortado = semanasBilleteras.length < todasBilleteras.length;
  const semanasClearing = clearingPorSemana(clearing.data, inicio, fin, hoy);
  const faltaClearing = semanasClearing.some((s) => s.ventas[0] === null && !s.enCurso);

  const sinVentas = (filas: SemanaVenta[]) => filas.every((f) => total(f.ventas) === null);
  const franja = "Muestra todo el año; la franja celeste son las semanas buscadas.";

  return (
    <div className="space-y-5">
      <ApiStatus
        fuentes={[
          { que: "las ventas", error: ventas.error, reintentar: ventas.retry },
          { que: "Yape y Plin", error: indicadores.error, reintentar: indicadores.retry },
          { que: "el clearing", error: clearing.error, reintentar: clearing.retry },
        ]}
      />
      <Atenuado loading={ventas.loading || indicadores.loading || clearing.loading}>
        <div className="space-y-5">
          {!ventas.error && (
            <Tarjeta
              titulo={`Venta semanal por área, ${anio}`}
              detalle={`Montos en soles (S/). ${franja}`}
              claves={<ClavesLineas series={AREAS} />}
              vacio={sinVentas(semanas)}
              tabla={
                <GroupedTable
                  headRows={[[th("SEM"), th("DEL / AL"), ...encabezado(AREAS)]]}
                  cols={["text", "text", ...columnas(AREAS)]}
                  rows={semanas.map((s) => [...guiaSemana(s), ...s.ventas, total(s.ventas)])}
                />
              }
            >
              <LineasSemanales etiqueta="Venta semanal por área" series={AREAS} semanas={semanas} from={from} to={to} />
            </Tarjeta>
          )}
          {!indicadores.error && (
            <Tarjeta
              titulo={`Yape y Plin por semana, ${anio}`}
              detalle={`Recargas virtuales de COSAC y CC juntas, en soles (S/). ${
                recortado ? `Empieza en la SEM ${semNumber(BILLETERAS_DESDE)}, porque Yape recién arrancó en enero; la franja celeste son las semanas buscadas.` : franja
              }`}
              claves={<ClavesLineas series={BILLETERAS} />}
              vacio={sinVentas(semanasBilleteras)}
              tabla={
                <GroupedTable
                  headRows={[[th("SEM"), th("DEL / AL"), ...encabezado(BILLETERAS), th("% YAPE")]]}
                  cols={["text", "text", ...columnas(BILLETERAS), "pct"]}
                  rows={semanasBilleteras.map((s) => [...guiaSemana(s), ...s.ventas, total(s.ventas), pctYape(s)])}
                />
              }
            >
              <LineasSemanales
                etiqueta="Yape y Plin por semana"
                series={BILLETERAS}
                semanas={semanasBilleteras}
                from={from}
                to={to}
                nota={(s) => {
                  const pct = pctYape(s);
                  return pct === null ? undefined : `Yape es el ${Math.round(pct)}% del total.`;
                }}
              />
            </Tarjeta>
          )}
          {!clearing.error && (
            <Tarjeta
              titulo={`Clearing por semana, ${anio}`}
              detalle={`Montos en soles (S/). ${franja} El clearing llega con una semana de atraso.`}
              claves={faltaClearing && <Clave marca={marcaSinDatos}>Semana sin datos: el clearing no está cargado en el sistema</Clave>}
              vacio={sinVentas(semanasClearing)}
              tabla={
                <GroupedTable
                  headRows={[[th("SEM"), th("DEL / AL"), th("CLEARING")]]}
                  cols={["text", "text", "moneyBold"]}
                  rows={semanasClearing.map((s) => [...guiaSemana(s), ...s.ventas])}
                  fill={false}
                />
              }
            >
              <BarrasSemanales
                etiqueta="Clearing por semana"
                series={CLEARING}
                semanas={semanasClearing}
                from={from}
                to={to}
                nota={(s) => (s.enCurso && s.ventas[0] === null ? "Pendiente: el clearing llega con una semana de atraso." : undefined)}
              />
            </Tarjeta>
          )}
        </div>
      </Atenuado>
    </div>
  );
}
