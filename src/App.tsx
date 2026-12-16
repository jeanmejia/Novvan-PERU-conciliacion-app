import { useState } from "react";
import { WeekPicker } from "./components/WeekPicker";
import { todayISO, weekRange } from "./lib/utils";
import type { ISODate } from "./types";
import { RedRecargas } from "./views/RedRecargas";
import { Resumen } from "./views/Resumen";
import { RvBancos } from "./views/RvBancos";
import { VentaOB } from "./views/VentaOB";
import { useAuth } from "./auth/AuthContext";

const TABS = [
  { id: "resumen", label: "RESUMEN" },
  { id: "red", label: "RED DE RECARGAS" },
  { id: "bancos", label: "RV BANCOS" },
  { id: "ob", label: "VENTA DE RECARGAS OB" },
] as const;
type TabId = (typeof TABS)[number]["id"];

export default function App() {
  const [tab, setTab] = useState<TabId>("resumen");
  // Arranca en la semana del último día con ventas
  const [day, setDay] = useState<ISODate>(
    todayISO
  );
  const [weeks, setWeeks] = useState(1); // shared by every tab
  const { from, to } = weekRange(day, weeks);
  const { session, logout } = useAuth();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-300 bg-white">
        <div className="mx-auto max-w-[1920px] px-4 pt-5 lg:px-6">
          {/* Title centered; user on the right (stacked on narrow screens) */}
          <div className="flex flex-col items-center gap-3 lg:grid lg:grid-cols-[1fr_auto_1fr]">
            <div className="hidden lg:block" />
            <h1 className="text-center text-lg font-semibold xl:text-xl">
              SISTEMA DE CONCILIACIÓN DE RECARGAS Y ABONOS DE CORREDORES COMPLEMENTARIOS
            </h1>
            <div className="flex items-center gap-3 text-sm text-slate-600 lg:justify-self-end">
              <span>{session?.user}</span>
              <button
                onClick={logout}
                className="rounded border border-slate-300 bg-white px-3 py-1 hover:bg-slate-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sem"
              >
                Cerrar sesión
              </button>
            </div>
          </div>
          <nav
            role="tablist"
            aria-label="Vistas"
            className="mt-4 flex gap-1 overflow-x-auto sm:justify-center"
          >
            {TABS.map((t) => (
              <button
                key={t.id}
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={`whitespace-nowrap border-b-2 px-4 py-2 text-sm font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-sem ${
                  tab === t.id
                    ? "border-sem text-sem"
                    : "border-transparent text-slate-600 hover:text-slate-900"
                }`}
              >
                {t.label}
              </button>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-[1920px] space-y-5 px-4 py-6 lg:px-6">
        <WeekPicker day={day} onChange={setDay} weeks={weeks} onWeeksChange={setWeeks} />
        {tab === "resumen" && <Resumen from={from} to={to} />}
        {tab === "red" && <RedRecargas from={from} to={to} onGoToWeek={setDay} />}
        {tab === "bancos" && <RvBancos from={from} to={to} onGoToWeek={setDay} />}
        {tab === "ob" && <VentaOB from={from} to={to} onGoToWeek={setDay} />}
      </main>
    </div>
  );
}
