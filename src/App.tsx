import { useEffect, useState } from "react";
import { SEMANAS_OPCIONES, WeekPicker } from "./components/WeekPicker";
import { Punto } from "./components/EstadoPunto";
import { Desplegable } from "./components/Desplegable";
import { useSemaforo, type ClaveSemaforo } from "./components/Semaforo";
import { AccionesAbonos, VentanaAbonosModal, type VentanaAbonos } from "./components/VentanaAbonos";
import type { AbonoTipo } from "./api/abonos";
import { ABONOS } from "./lib/abonosConfig";
import { todayISO, weekRange, weekStart } from "./lib/utils";
import type { ISODate } from "./types";
import { RedRecargas } from "./views/RedRecargas";
import { Resumen } from "./views/Resumen";
import { RvBancos } from "./views/RvBancos";
import { RvIndicadores } from "./views/RvIndicadores";
import { VentaOB } from "./views/VentaOB";
import { useAuth } from "./auth/AuthContext";

// `pestana` is the text of the menu tab (short: the menu must fit on laptops); `titulo`, the heading of the page
const TABS = [
  { id: "resumen", pestana: "Resumen", titulo: "Resumen", clave: "RESUMEN", tipo: null },
  { id: "red", pestana: "Red de Recargas", titulo: "Red de Recargas", clave: "RED", tipo: "RED" },
  { id: "bancos", pestana: "Recargas Virtuales", titulo: "Recargas Virtuales", clave: "RVB", tipo: "RVB" },
  { id: "ob", pestana: "Venta de Recargas OB", titulo: "Venta de Recargas OB", clave: "OB", tipo: "OB" },
  // Read-only: no abonos, so no light either
  { id: "indicadores", pestana: "RV Indicadores", titulo: "RECARGAS VIRTUALES - INDICADORES SEMANALES", clave: null, tipo: null },
] as const satisfies readonly { id: string; pestana: string; titulo: string; clave: ClaveSemaforo | null; tipo: AbonoTipo | null }[];
type TabId = (typeof TABS)[number]["id"];

interface Vista {
  tab: TabId;
  day: ISODate;
  weeks: number;
}

/**
 * Width and side margins shared by the header and the content, so their edges line up.
 * Capped so the page does not stretch on wide screens; the margins grow with the screen, staying narrow
 * on laptops so the widest tables (20 columns) still fit.
 */
const CONTENEDOR = "mx-auto w-full max-w-[1600px] px-4 sm:px-6 lg:px-8 2xl:px-16";

/** The last tab and week are kept in the browser, so the user comes back where they left off. */
const VISTA_KEY = "conciliacion.vista";

function leerVista(): Vista {
  const porDefecto: Vista = { tab: "resumen", day: todayISO(), weeks: 1 };
  try {
    const v = JSON.parse(localStorage.getItem(VISTA_KEY) ?? "null") as Partial<Vista> | null;
    if (!v) return porDefecto;
    // Anything invalid (old format, hand-edited, a future day) falls back to the default
    return {
      tab: TABS.some((t) => t.id === v.tab) ? (v.tab as TabId) : porDefecto.tab,
      day: typeof v.day === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.day) && v.day <= porDefecto.day ? v.day : porDefecto.day,
      weeks: SEMANAS_OPCIONES.includes(v.weeks as number) ? (v.weeks as number) : porDefecto.weeks,
    };
  } catch {
    return porDefecto;
  }
}

export default function App({ onCambiarModulo }: { onCambiarModulo: () => void }) {
  const [vista, setVista] = useState(leerVista);
  const { tab, day, weeks } = vista;
  useEffect(() => {
    try {
      localStorage.setItem(VISTA_KEY, JSON.stringify(vista));
    } catch {
      // storage full or disabled: the app works the same, it just will not remember
    }
  }, [vista]);
  // Browser tab title: the current view first, so it reads whole in a narrow tab
  useEffect(() => {
    document.title = `${TABS.find((t) => t.id === tab)!.pestana} · Conciliación`;
  }, [tab]);
  const setTab = (t: TabId) => setVista((v) => ({ ...v, tab: t }));
  /** From the Resumen: opens a tab on the week of `monday` (that week becomes the one searched). */
  const irAPestana = (clave: string, monday: ISODate) => {
    const destino = TABS.find((t) => t.clave === clave);
    if (destino) setVista((v) => ({ ...v, tab: destino.id, day: monday }));
  };
  const setDay = (d: ISODate) => setVista((v) => ({ ...v, day: d }));
  const setWeeks = (n: number) => setVista((v) => ({ ...v, weeks: n }));
  const { from, to } = weekRange(day, weeks);
  const { session, logout } = useAuth();
  // Bumped after an upload or a void: the tables and the lights reload their abonos
  const [abonosVersion, setAbonosVersion] = useState(0);
  const [ventana, setVentana] = useState<VentanaAbonos | null>(null);
  // Lights of the selected week (the newest one shown)
  const semaforo = useSemaforo(weekStart(day), abonosVersion);
  const tipo = TABS.find((t) => t.id === tab)!.tipo; // abonos of the current tab (none in the Resumen)
  const subir = (monday: ISODate) => tipo && setVentana({ tipo, vista: "subir", esperada: monday });

  const actual = TABS.find((t) => t.id === tab)!;
  const usuario = session?.user ?? "";

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Fixed while scrolling, in one row: brand, tabs with their lights, week search and user */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
        <div className={`${CONTENEDOR} flex flex-wrap items-center gap-x-6 xl:h-14 xl:flex-nowrap xl:gap-x-4 2xl:gap-x-6`}>
          <h1
            className="flex h-12 items-center gap-2 xl:h-auto"
            title="Sistema de Conciliación de Recargas y Abonos de Corredores Complementarios"
          >
            <span className="h-6 w-1 rounded-full bg-sem" aria-hidden="true" />
            <span className="leading-tight">
              <span className="block whitespace-nowrap text-sm font-semibold">Conciliación</span>
              <span className="block whitespace-nowrap text-[11px] text-slate-500">Corredores complementarios</span>
            </span>
          </h1>
          <div className="ml-auto flex items-center gap-2 xl:order-last xl:ml-0">
            <WeekPicker day={day} onChange={setDay} weeks={weeks} onWeeksChange={setWeeks} />
            <Desplegable
              etiqueta={`Usuario ${usuario}`}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-slate-100 text-sm font-semibold uppercase text-slate-700 hover:bg-slate-200"
              boton={usuario.slice(0, 1) || "?"}
            >
              {(cerrar) => (
                <div className="w-48 py-1 text-sm">
                  <p className="truncate border-b border-slate-100 px-3 py-2 text-slate-500">
                    Sesión de <span className="font-semibold text-slate-900">{usuario}</span>
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      cerrar();
                      onCambiarModulo();
                    }}
                    className="block w-full px-3 py-2 text-left hover:bg-slate-50 focus-visible:bg-slate-100 focus-visible:outline-none"
                  >
                    Cambiar de sistema
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      cerrar();
                      logout();
                    }}
                    className="block w-full px-3 py-2 text-left hover:bg-slate-50 focus-visible:bg-slate-100 focus-visible:outline-none"
                  >
                    Cerrar sesión
                  </button>
                </div>
              )}
            </Desplegable>
          </div>
          <nav role="tablist" aria-label="Vistas" className="flex w-full gap-1 self-stretch overflow-x-auto xl:mx-auto xl:w-auto xl:gap-0 2xl:gap-1">
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`flex items-center whitespace-nowrap border-b-2 px-3 py-2.5 text-sm xl:px-2 2xl:px-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sem ${
                  tab === t.id
                    ? "border-sem font-semibold text-sem"
                    : "border-transparent text-slate-500 hover:text-slate-900"
                }`}
              >
                {t.pestana}
                {t.clave && <Punto estado={semaforo.estados[t.clave]} monday={weekStart(day)} />}
              </button>
            ))}
          </nav>
        </div>
      </header>
      <main className={`${CONTENEDOR} space-y-5 py-6`}>
        {/* View title and, in the tabs with abonos, their actions */}
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
          <h2 className="text-lg font-semibold text-slate-900">{actual.titulo}</h2>
          {tipo && <AccionesAbonos cfg={ABONOS[tipo]} onAbrir={setVentana} />}
        </div>
        {tab === "resumen" && <Resumen from={from} to={to} onIr={irAPestana} />}
        {tab === "red" && <RedRecargas from={from} to={to} refresh={abonosVersion} onSubir={subir} />}
        {tab === "bancos" && <RvBancos from={from} to={to} refresh={abonosVersion} onSubir={subir} />}
        {tab === "ob" && <VentaOB from={from} to={to} refresh={abonosVersion} onSubir={subir} />}
        {tab === "indicadores" && <RvIndicadores from={from} to={to} />}
      </main>
      {ventana && (
        <VentanaAbonosModal
          ventana={ventana}
          from={from}
          to={to}
          onClose={() => setVentana(null)}
          onSaved={() => setAbonosVersion((n) => n + 1)}
          onGoToWeek={setDay}
        />
      )}
    </div>
  );
}
