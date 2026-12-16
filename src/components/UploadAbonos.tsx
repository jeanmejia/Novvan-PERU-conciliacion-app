import { useState, type ChangeEvent } from 'react';
import {
  anularCarga,
  fetchCargaActiva,
  fetchHistorial,
  registrarCarga,
  type AbonoTipo,
  type Carga,
  type CargaActiva,
} from '../api/abonos';
import { useAuth } from '../auth/AuthContext';
import { useWeekData } from '../hooks/useWeekData';
import type { AbonoConfig } from '../lib/abonosConfig';
import { leerArchivoAbonos, type ArchivoAbonos } from '../lib/abonosFile';
import { addDays, fmtMoney, fmtShort } from '../lib/utils';
import type { ISODate } from '../types';

const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sem';
const btnPrimary = `rounded bg-sem px-3 py-1.5 text-sm font-medium text-white hover:bg-sem/90 disabled:cursor-not-allowed disabled:opacity-50 ${focus}`;
const btnSecondary = `rounded border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 ${focus}`;
const cell = 'border border-slate-300 px-2 py-1 text-sm whitespace-nowrap';

type Estado =
  | { fase: 'inicio' }
  | { fase: 'leyendo' }
  | { fase: 'revision'; archivo: ArchivoAbonos; activa: CargaActiva | null; guardando?: boolean; error?: string }
  | { fase: 'listo'; anio: number; semana: number; monday: ISODate; filas: number; monto: number; reemplazo: boolean }
  | { fase: 'error'; msj: string };

interface Props {
  cfg: AbonoConfig;
  from: ISODate;
  to: ISODate;
  /** Called after saving or voiding an upload, to reload the abonos of the tables. */
  onSaved: () => void;
  /** Moves the week picker to the week of `monday`. */
  onGoToWeek: (monday: ISODate) => void;
}

/** Upload of the weekly abonos file of one tab: template, preview, replace warning and history. */
export function UploadAbonos({ cfg, from, to, onSaved, onGoToWeek }: Props) {
  const { session } = useAuth();
  const [estado, setEstado] = useState<Estado>({ fase: 'inicio' });
  const [verHistorial, setVerHistorial] = useState(false);
  const [historialKey, setHistorialKey] = useState(0); // remounts the history to reload it
  const ocupado = estado.fase === 'leyendo' || (estado.fase === 'revision' && estado.guardando);

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // the same file can be chosen again
    if (!file) return;
    setEstado({ fase: 'leyendo' });
    try {
      const archivo = await leerArchivoAbonos(file, cfg);
      const activa = archivo.errores.length ? null : await fetchCargaActiva(cfg.tipo, archivo.anio!, archivo.semana!);
      setEstado({ fase: 'revision', archivo, activa });
    } catch (err) {
      setEstado({ fase: 'error', msj: err instanceof Error ? err.message : 'No se pudo leer el archivo.' });
    }
  }

  async function guardar(archivo: ArchivoAbonos, activa: CargaActiva | null) {
    setEstado({ fase: 'revision', archivo, activa, guardando: true });
    try {
      const r = await registrarCarga({
        tipo: cfg.tipo,
        anio: archivo.anio!,
        semana: archivo.semana!,
        nombrearchivo: archivo.nombre,
        hash: archivo.hash,
        usuario: session?.user ?? '',
        filas: archivo.filas,
      });
      setEstado({ fase: 'listo', anio: archivo.anio!, semana: archivo.semana!, monday: archivo.monday!, filas: r.filas, monto: r.monto, reemplazo: r.reemplazo });
      setHistorialKey((k) => k + 1);
      onSaved();
    } catch (err) {
      setEstado({ fase: 'revision', archivo, activa, error: err instanceof Error ? err.message : 'No pudimos guardar los abonos. Inténtalo de nuevo.' });
    }
  }

  const cerrar = () => setEstado({ fase: 'inicio' });

  return (
    <section className="space-y-3 rounded border border-slate-300 bg-white p-4">
      <div className="text-center">
        <h2 className="text-sm font-semibold">Abonos · {cfg.pestana}</h2>
        <p className="mx-auto mt-1 max-w-3xl text-sm text-slate-600">
          Sube aquí el Excel con los abonos de la semana. Los verás en la tabla semanal junto a la venta del sistema, para
          que ubiques rápido cualquier diferencia.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-center gap-2">
        <label
          className={`inline-block cursor-pointer rounded bg-sem px-3 py-1.5 text-sm font-medium text-white hover:bg-sem/90 focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-sem ${
            ocupado ? 'pointer-events-none opacity-50' : ''
          }`}
        >
          Subir Excel de abonos
          <input type="file" accept=".xlsx,.xls" onChange={onFile} disabled={ocupado} className="sr-only" />
        </label>
        <a href={cfg.plantilla} download className={btnSecondary}>
          Descargar plantilla
        </a>
        <button type="button" className={btnSecondary} aria-expanded={verHistorial} onClick={() => setVerHistorial((v) => !v)}>
          {verHistorial ? 'Ocultar historial' : 'Ver historial de cargas'}
        </button>
      </div>

      {estado.fase === 'leyendo' && (
        <p role="status" className="text-center text-sm text-slate-600">
          Revisando el archivo…
        </p>
      )}

      {estado.fase === 'error' && (
        <div role="alert" className="flex flex-wrap items-center justify-center gap-3 text-sm text-red-700">
          <span>{estado.msj}</span>
          <button type="button" className={btnSecondary} onClick={cerrar}>
            Cerrar
          </button>
        </div>
      )}

      {estado.fase === 'revision' && (
        <Revision
          cfg={cfg}
          archivo={estado.archivo}
          activa={estado.activa}
          guardando={!!estado.guardando}
          error={estado.error}
          onGuardar={() => guardar(estado.archivo, estado.activa)}
          onCancelar={cerrar}
        />
      )}

      {estado.fase === 'listo' && (
        <div role="status" className="flex flex-wrap items-center justify-center gap-3 rounded border border-green-300 bg-green-50 p-3 text-sm text-green-800">
          <span>
            ¡Listo! Se guardaron los abonos de la SEM {estado.semana} de {estado.anio}: {estado.filas} filas por un total de{' '}
            {fmtMoney(estado.monto)}.{estado.reemplazo ? ' Reemplazan a los que estaban cargados antes.' : ''}
          </span>
          {(estado.monday < from || estado.monday > to) && (
            <button type="button" className={btnSecondary} onClick={() => onGoToWeek(estado.monday)}>
              Ir a la SEM {estado.semana}
            </button>
          )}
          <button type="button" className={btnSecondary} onClick={cerrar}>
            Cerrar
          </button>
        </div>
      )}

      {verHistorial && (
        <HistorialCargas
          key={historialKey}
          cfg={cfg}
          from={from}
          to={to}
          usuario={session?.user ?? ''}
          onChanged={onSaved}
        />
      )}
    </section>
  );
}

function Revision({
  cfg,
  archivo,
  activa,
  guardando,
  error,
  onGuardar,
  onCancelar,
}: {
  cfg: AbonoConfig;
  archivo: ArchivoAbonos;
  activa: CargaActiva | null;
  guardando: boolean;
  error?: string;
  onGuardar: () => void;
  onCancelar: () => void;
}) {
  const conErrores = archivo.errores.length > 0;
  const repetido = !conErrores && activa !== null && activa.hash === archivo.hash;
  const puedeGuardar = !conErrores && !repetido;
  const filasPor = (codigo: string) => archivo.filas.filter((f) => f.entidad === codigo).length;

  return (
    <div className="space-y-3 rounded border border-slate-300 bg-slate-50 p-3">
      <div>
        <h3 className="text-sm font-semibold">Vista previa de {archivo.nombre}</h3>
        {archivo.monday && (
          <p className="text-sm text-slate-700">
            SEM {archivo.semana} de {archivo.anio} · {fmtShort(archivo.monday)} al {fmtShort(addDays(archivo.monday, 6))} ·{' '}
            {archivo.filas.length} filas · Total {fmtMoney(archivo.total)}
          </p>
        )}
      </div>

      {conErrores && (
        <div role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          <p className="font-semibold">Encontramos algunos problemas en el archivo. Corrígelos en el Excel y vuelve a subirlo:</p>
          <ul className="mt-1 list-disc pl-5">
            {archivo.errores.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      {repetido && activa && (
        <div role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          Este archivo ya se subió para la SEM {archivo.semana} (lo cargó {activa.usuario} el {activa.fechaCarga}), así que no
          hay nada nuevo que guardar.
        </div>
      )}

      {puedeGuardar && activa && (
        <div role="status" className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          Ojo: la SEM {archivo.semana} ya tiene abonos cargados (<b>{activa.archivo}</b>, subido por {activa.usuario} el{' '}
          {activa.fechaCarga}, por {fmtMoney(activa.monto)}). Si continúas, <b>se reemplazarán</b> por los de este archivo; la
          carga anterior se conservará en el historial.
        </div>
      )}

      {!conErrores && (
        <table className="border-collapse bg-white">
          <thead>
            <tr className="bg-slate-100">
              <th className={`${cell} text-left`}>{cfg.columna}</th>
              <th className={`${cell} text-center`}>FILAS</th>
              <th className={`${cell} text-right`}>IMPORTE</th>
            </tr>
          </thead>
          <tbody>
            {cfg.entidades.map((e) => (
              <tr key={e.codigo}>
                <td className={cell}>{e.nombre}</td>
                <td className={`${cell} text-center tabular-nums`}>{filasPor(e.codigo)}</td>
                <td className={`${cell} text-right tabular-nums`}>{fmtMoney(archivo.porEntidad[e.codigo] ?? 0)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="bg-slate-100 font-bold">
              <td className={cell}>Total</td>
              <td className={`${cell} text-center tabular-nums`}>{archivo.filas.length}</td>
              <td className={`${cell} text-right tabular-nums`}>{fmtMoney(archivo.total)}</td>
            </tr>
          </tfoot>
        </table>
      )}

      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        {puedeGuardar && (
          <button type="button" className={btnPrimary} disabled={guardando} onClick={onGuardar}>
            {guardando ? 'Guardando…' : activa ? 'Reemplazar abonos' : 'Guardar abonos'}
          </button>
        )}
        <button type="button" className={btnSecondary} disabled={guardando} onClick={onCancelar}>
          {puedeGuardar ? 'Cancelar' : 'Cerrar'}
        </button>
      </div>
    </div>
  );
}

// useWeekData needs stable fetchers: one per tab
const HISTORIAL: Record<AbonoTipo, (from: ISODate, to: ISODate, signal?: AbortSignal) => Promise<Carga[]>> = {
  RED: (f, t, s) => fetchHistorial('RED', f, t, s),
  RVB: (f, t, s) => fetchHistorial('RVB', f, t, s),
  OB: (f, t, s) => fetchHistorial('OB', f, t, s),
};

const ESTADO_CLASE: Record<Carga['estado'], string> = {
  ACTIVA: 'bg-green-100 text-green-800',
  REEMPLAZADA: 'bg-slate-200 text-slate-700',
  ANULADA: 'bg-red-100 text-red-800',
};

function HistorialCargas({
  cfg,
  from,
  to,
  usuario,
  onChanged,
}: {
  cfg: AbonoConfig;
  from: ISODate;
  to: ISODate;
  usuario: string;
  onChanged: () => void;
}) {
  const { data, loading, error, retry } = useWeekData(HISTORIAL[cfg.tipo], from, to);
  const [anular, setAnular] = useState<{ id: number; motivo: string; enviando?: boolean; error?: string } | null>(null);

  async function confirmarAnulacion() {
    if (!anular || !anular.motivo.trim()) return;
    setAnular({ ...anular, enviando: true, error: undefined });
    try {
      await anularCarga(anular.id, usuario, anular.motivo.trim());
      setAnular(null);
      retry();
      onChanged();
    } catch (err) {
      setAnular({ ...anular, enviando: false, error: err instanceof Error ? err.message : 'No pudimos anular la carga. Inténtalo de nuevo.' });
    }
  }

  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold">
        Historial de cargas · {fmtShort(from)} al {fmtShort(to)}
      </h3>
      {loading && (
        <p role="status" className="text-sm text-slate-600">
          Cargando el historial…
        </p>
      )}
      {error && (
        <div role="alert" className="flex items-center gap-3 text-sm text-red-700">
          <span>No pudimos cargar el historial: {error}</span>
          <button type="button" className={btnSecondary} onClick={retry}>
            Reintentar
          </button>
        </div>
      )}
      {!loading && !error && data.length === 0 && (
        <p className="text-sm text-slate-600">Todavía no se han subido abonos para las semanas que estás viendo.</p>
      )}
      {data.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse bg-white">
            <thead>
              <tr className="bg-slate-100">
                {['SEM', 'ARCHIVO', 'SUBIDO POR', 'FECHA', 'FILAS', 'TOTAL', 'ESTADO', ''].map((h, i) => (
                  <th key={i} className={`${cell} text-center`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((c) => (
                <HistorialFila
                  key={c.id}
                  carga={c}
                  anular={anular?.id === c.id ? anular : null}
                  onAnular={() => setAnular({ id: c.id, motivo: '' })}
                  onMotivo={(motivo) => setAnular((a) => (a ? { ...a, motivo } : a))}
                  onConfirmar={confirmarAnulacion}
                  onCancelar={() => setAnular(null)}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function HistorialFila({
  carga: c,
  anular,
  onAnular,
  onMotivo,
  onConfirmar,
  onCancelar,
}: {
  carga: Carga;
  anular: { motivo: string; enviando?: boolean; error?: string } | null;
  onAnular: () => void;
  onMotivo: (motivo: string) => void;
  onConfirmar: () => void;
  onCancelar: () => void;
}) {
  const motivoId = `motivo-${c.id}`;
  return (
    <>
      <tr>
        <td className={`${cell} text-center`}>
          {c.semana} / {c.anio}
        </td>
        <td className={cell}>{c.archivo}</td>
        <td className={cell}>{c.usuario}</td>
        <td className={`${cell} text-center tabular-nums`}>{c.fechaCarga}</td>
        <td className={`${cell} text-center tabular-nums`}>{c.filas}</td>
        <td className={`${cell} text-right tabular-nums`}>{fmtMoney(c.monto)}</td>
        <td className={`${cell} text-center`}>
          <span
            className={`rounded px-2 py-0.5 text-xs font-semibold ${ESTADO_CLASE[c.estado]}`}
            title={c.estado === 'ANULADA' ? `Anulada por ${c.usuarioAnula} el ${c.fechaAnula}: ${c.motivoAnula}` : undefined}
          >
            {c.estado}
          </span>
        </td>
        <td className={`${cell} text-center`}>
          {c.estado === 'ACTIVA' && !anular && (
            <button type="button" className="text-sm text-red-700 underline hover:text-red-900" onClick={onAnular}>
              Anular
            </button>
          )}
        </td>
      </tr>
      {anular && (
        <tr>
          <td colSpan={8} className="border border-slate-300 bg-red-50 p-3">
            <div className="flex flex-wrap items-end gap-2 text-sm">
              <label htmlFor={motivoId} className="flex flex-col gap-1">
                <span>
                  ¿Por qué anulas la carga de la SEM {c.semana}? Ten en cuenta que la semana quedará sin abonos.
                </span>
                <input
                  id={motivoId}
                  type="text"
                  maxLength={500}
                  autoFocus
                  value={anular.motivo}
                  onChange={(e) => onMotivo(e.target.value)}
                  className={`w-96 max-w-full rounded border border-slate-300 bg-white px-2 py-1 ${focus}`}
                />
              </label>
              <button
                type="button"
                className={`rounded bg-red-700 px-3 py-1.5 font-medium text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50 ${focus}`}
                disabled={!anular.motivo.trim() || anular.enviando}
                onClick={onConfirmar}
              >
                {anular.enviando ? 'Anulando…' : 'Anular carga'}
              </button>
              <button type="button" className={btnSecondary} disabled={anular.enviando} onClick={onCancelar}>
                Cancelar
              </button>
            </div>
            {anular.error && (
              <p role="alert" className="mt-2 text-sm text-red-700">
                {anular.error}
              </p>
            )}
          </td>
        </tr>
      )}
    </>
  );
}
