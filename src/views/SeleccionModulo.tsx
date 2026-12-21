import { useEffect, type ReactNode } from "react";
import { useAuth } from "../auth/AuthContext";
import logo from "../assets/Novvan_logo.png";

export type Modulo = "cosac" | "complementarios";

const MODULOS: { id: Modulo; titulo: string; detalle: string; icono: ReactNode }[] = [
  {
    id: "cosac",
    titulo: "Abonos COSAC",
    detalle: "Conciliación de recargas y abonos del COSAC.",
    icono: <BusIcon />,
  },
  {
    id: "complementarios",
    titulo: "Abonos Corredores Complementarios",
    detalle: "Red de Recargas, Recargas Virtuales y Venta de Recargas OB.",
    icono: <RutasIcon />,
  },
];

/** Shown after signing in: the user picks which abonos to work with. */
export function SeleccionModulo({ onElegir }: { onElegir: (m: Modulo) => void }) {
  return (
    <Pantalla titulo={"Selección de sistema"}>
      <div className="w-full max-w-3xl">
        <h2 className="text-2xl font-bold text-slate-900">¿Qué abonos quieres conciliar?</h2>
        <p className="mt-1 text-sm text-slate-500">Elige un sistema para continuar.</p>
        <div className="mt-8 grid gap-4 sm:grid-cols-2">
          {MODULOS.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => onElegir(m.id)}
              className="group flex flex-col items-start rounded-xl border border-slate-200 bg-white p-6 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-sem hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sem"
            >
              <span className="flex h-12 w-12 items-center justify-center rounded-lg bg-sem/10 text-sem">{m.icono}</span>
              <span className="mt-5 text-lg font-semibold text-slate-900">{m.titulo}</span>
              <span className="mt-1 text-sm text-slate-500">{m.detalle}</span>
              <span className="mt-6 text-sm font-semibold text-sem group-hover:underline">Ingresar →</span>
            </button>
          ))}
        </div>
      </div>
    </Pantalla>
  );
}

/** Placeholder for a module that has not been built yet. */
export function EnConstruccion({ titulo, onVolver }: { titulo: string; onVolver: () => void }) {
  return (
    <Pantalla titulo={titulo}>
      <div className="w-full max-w-md text-center">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-amber-100 text-amber-600">
          <ConstruccionIcon />
        </span>
        <h2 className="mt-6 text-2xl font-bold text-slate-900">{titulo}</h2>
        <p className="mt-2 text-sm text-slate-500">
          Esta sección está en construcción. Pronto podrás conciliar aquí sus recargas y abonos.
        </p>
        <button
          type="button"
          onClick={onVolver}
          className="mt-8 rounded-lg bg-sem px-4 py-2 text-sm font-semibold text-white hover:bg-sem/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sem"
        >
          ← Volver a la selección
        </button>
      </div>
    </Pantalla>
  );
}

/** Page frame shared by the selection and the placeholder: logo, user and sign-out on top. */
function Pantalla({ titulo, children }: { titulo: string; children: ReactNode }) {
  useEffect(() => {
    document.title = `${titulo} · Conciliación`;
  }, [titulo]);
  const { session, logout } = useAuth();
  return (
    <div className="flex min-h-screen flex-col bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-14 w-full max-w-[1600px] items-center justify-between px-4 sm:px-6 lg:px-8 2xl:px-16">
          <img src={logo} alt="Novvan" className="h-7 w-auto" />
          <div className="flex items-center gap-3 text-sm">
            <span className="text-slate-500">
              Sesión de <span className="font-semibold text-slate-900">{session?.user}</span>
            </span>
            <button
              type="button"
              onClick={logout}
              className="rounded-lg px-3 py-1.5 text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sem"
            >
              Cerrar sesión
            </button>
          </div>
        </div>
      </header>
      <main className="flex flex-1 items-start justify-center px-4 py-12 sm:items-center sm:px-6">{children}</main>
    </div>
  );
}

function BusIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="3" width="16" height="14" rx="2" />
      <path d="M4 11h16M8 21v-4M16 21v-4" />
      <circle cx="8" cy="14" r="0.5" fill="currentColor" />
      <circle cx="16" cy="14" r="0.5" fill="currentColor" />
    </svg>
  );
}

function RutasIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="6" cy="19" r="2" />
      <circle cx="18" cy="5" r="2" />
      <path d="M8 19h8a3 3 0 0 0 0-6H8a3 3 0 0 1 0-6h8" />
    </svg>
  );
}

function ConstruccionIcon() {
  return (
    <svg viewBox="0 0 24 24" className="h-8 w-8" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 20h20M5 20l4-14h6l4 14" />
      <path d="M7.5 12h9M6.5 16h11" />
    </svg>
  );
}
