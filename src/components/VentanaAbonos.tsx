import { useState, type ChangeEvent, type DragEvent } from 'react';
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
import { ABONOS, type AbonoConfig } from '../lib/abonosConfig';
import { leerArchivoAbonos, type ArchivoAbonos } from '../lib/abonosFile';
import { addDays, fmtDay, fmtDayText, fmtMoney, semNumber } from '../lib/utils';
import { Modal } from './Modal';
import { useToast } from './Toast';
import type { ISODate } from '../types';

const focus = 'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sem';
const btnPrimary = `rounded bg-sem px-3 py-1.5 text-sm font-medium text-white hover:bg-sem/90 disabled:cursor-not-allowed disabled:opacity-50 ${focus}`;
const btnSecondary = `rounded border border-slate-300 bg-white px-3 py-1.5 text-sm hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 ${focus}`;
/** Quiet action next to the main one. */
const btnTexto = `rounded px-3 py-1.5 text-sm text-slate-600 hover:bg-slate-100 hover:text-slate-900 ${focus}`;
const cell = 'border border-slate-300 px-2 py-1 text-sm whitespace-nowrap';

type Estado =
  | { fase: 'inicio' }
  | { fase: 'leyendo' }
  | { fase: 'revision'; archivo: ArchivoAbonos; activa: CargaActiva | null; guardando?: boolean; error?: string }
  | { fase: 'error'; msj: string };

/** Which abonos window is open: the upload (optionally started from a week of the table) or the history. */
export type VentanaAbonos = { tipo: AbonoTipo; vista: 'subir'; esperada?: ISODate } | { tipo: AbonoTipo; vista: 'historial' };

/** Abonos actions of the current tab, shown in the week bar of the header. */
export function AccionesAbonos({ cfg, onAbrir }: { cfg: AbonoConfig; onAbrir: (v: VentanaAbonos) => void }) {
  const chico = 'px-2.5 py-1';
  return (
    <div className="flex items-center gap-1.5" role="group" aria-label={`Abonos de ${cfg.pestana}`}>
      <button type="button" className={`${btnPrimary} ${chico}`} onClick={() => onAbrir({ tipo: cfg.tipo, vista: 'subir' })}>
        <span aria-hidden="true">⬆</span> Subir abonos
      </button>
      <a href={cfg.plantilla} download className={`${btnTexto} ${chico}`}>
        Plantilla
      </a>
      <button type="button" className={`${btnTexto} ${chico}`} onClick={() => onAbrir({ tipo: cfg.tipo, vista: 'historial' })}>
        Historial
      </button>
    </div>
  );
}

interface VentanaProps {
  ventana: VentanaAbonos;
  from: ISODate;
  to: ISODate;
  onClose: () => void;
  /** Called after saving or voiding an upload, to reload the abonos of the tables and the lights. */
  onSaved: () => void;
  /** Moves the week picker to the week of `monday`. */
  onGoToWeek: (monday: ISODate) => void;
}

/** The upload or the history of one tab, in a window over the page. */
export function VentanaAbonosModal({ ventana, from, to, onClose, onSaved, onGoToWeek }: VentanaProps) {
  const cfg = ABONOS[ventana.tipo];
  const { session } = useAuth();
  if (ventana.vista === 'historial') {
    return (
      <Modal titulo={`Historial de cargas · ${cfg.pestana}`} subtitulo={`${fmtDay(from)} al ${fmtDay(to)}`} onClose={onClose} ancho>
        <HistorialCargas cfg={cfg} from={from} to={to} usuario={session?.user ?? ''} onChanged={onSaved} />
      </Modal>
    );
  }
  const e = ventana.esperada;
  return (
    <Modal
      titulo={`Subir abonos · ${cfg.pestana}`}
      subtitulo={e ? `Para la SEM ${semNumber(e)}: ${fmtDay(e)} al ${fmtDay(addDays(e, 6))}` : undefined}
      onClose={onClose}
    >
      <SubirAbonos cfg={cfg} esperada={e} from={from} to={to} onDone={onClose} onSaved={onSaved} onGoToWeek={onGoToWeek} />
    </Modal>
  );
}

/** Upload of the weekly abonos file: drop zone, preview, replace warning and save. */
function SubirAbonos({
  cfg,
  esperada,
  from,
  to,
  onDone,
  onSaved,
  onGoToWeek,
}: {
  cfg: AbonoConfig;
  esperada?: ISODate;
  from: ISODate;
  to: ISODate;
  onDone: () => void;
  onSaved: () => void;
  onGoToWeek: (monday: ISODate) => void;
}) {
  const { session } = useAuth();
  const toast = useToast();
  const [estado, setEstado] = useState<Estado>({ fase: 'inicio' });
  const [encima, setEncima] = useState(false); // a file is being dragged over the drop zone

  async function leer(file: File) {
    setEstado({ fase: 'leyendo' });
    try {
      const archivo = await leerArchivoAbonos(file, cfg);
      const activa = archivo.errores.length ? null : await fetchCargaActiva(cfg.tipo, archivo.anio!, archivo.semana!);
      setEstado({ fase: 'revision', archivo, activa });
    } catch (err) {
      setEstado({ fase: 'error', msj: err instanceof Error ? err.message : 'No se pudo leer el archivo.' });
    }
  }

  function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ''; // the same file can be chosen again
    if (file) leer(file);
  }

  function onDrop(e: DragEvent<HTMLLabelElement>) {
    e.preventDefault();
    setEncima(false);
    const file = e.dataTransfer.files?.[0];
    if (file) leer(file);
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
      onSaved();
      onDone();
      const monday = archivo.monday!;
      toast(
        `Abonos de la SEM ${archivo.semana} de ${archivo.anio} guardados: ${r.filas} filas por ${fmtMoney(r.monto)}.` +
          (r.reemplazo ? ' Reemplazan a los anteriores.' : ''),
        // The week saved may not be on screen: offer to go there
        monday < from || monday > to ? { label: `Ir a la SEM ${archivo.semana}`, onClick: () => onGoToWeek(monday) } : undefined,
      );
    } catch (err) {
      setEstado({ fase: 'revision', archivo, activa, error: err instanceof Error ? err.message : 'No pudimos guardar los abonos. Inténtalo de nuevo.' });
    }
  }

  const otroArchivo = () => setEstado({ fase: 'inicio' });

  if (estado.fase === 'revision') {
    return (
      <Revision
        cfg={cfg}
        archivo={estado.archivo}
        activa={estado.activa}
        esperada={esperada}
        guardando={!!estado.guardando}
        error={estado.error}
        onGuardar={() => guardar(estado.archivo, estado.activa)}
        onOtro={otroArchivo}
        onCancelar={onDone}
      />
    );
  }

  return (
    <div className="space-y-3">
      <label
        onDragOver={(e) => {
          e.preventDefault();
          setEncima(true);
        }}
        onDragLeave={() => setEncima(false)}
        onDrop={onDrop}
        className={`flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed px-6 py-10 text-center focus-within:outline focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-sem ${
          encima ? 'border-sem bg-sem/5' : 'border-slate-300 hover:border-sem hover:bg-slate-50'
        } ${estado.fase === 'leyendo' ? 'pointer-events-none opacity-60' : ''}`}
      >
        <span aria-hidden="true" className="text-2xl text-sem">
          ⬆
        </span>
        <span className="text-sm font-medium">
          {estado.fase === 'leyendo' ? 'Revisando el archivo…' : 'Arrastra aquí el Excel de abonos o haz clic para elegirlo'}
        </span>
        <span className="text-xs text-slate-500">Archivos .xlsx o .xls, con el formato de la plantilla.</span>
        <input type="file" accept=".xlsx,.xls" onChange={onFile} disabled={estado.fase === 'leyendo'} className="sr-only" />
      </label>

      {estado.fase === 'error' && (
        <p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">
          {estado.msj}
        </p>
      )}

      <p className="text-center text-xs text-slate-600">
        ¿No tienes el formato?{' '}
        <a href={cfg.plantilla} download className="font-medium text-sem underline">
          Descarga la plantilla
        </a>
        . Al guardar, los abonos aparecen en la tabla semanal junto a la venta del sistema.
      </p>
    </div>
  );
}

function Revision({
  cfg,
  archivo,
  activa,
  esperada,
  guardando,
  error,
  onGuardar,
  onOtro,
  onCancelar,
}: {
  cfg: AbonoConfig;
  archivo: ArchivoAbonos;
  activa: CargaActiva | null;
  /** Week the upload was started from (the "Subir" link of the table), if any. */
  esperada?: ISODate;
  guardando: boolean;
  error?: string;
  onGuardar: () => void;
  /** Back to the drop zone to choose another file. */
  onOtro: () => void;
  onCancelar: () => void;
}) {
  const conErrores = archivo.errores.length > 0;
  const repetido = !conErrores && activa !== null && activa.hash === archivo.hash;
  const puedeGuardar = !conErrores && !repetido;
  const filasPor = (codigo: string) => archivo.filas.filter((f) => f.entidad === codigo).length;
  const otraSemana = !conErrores && esperada && archivo.monday && archivo.monday !== esperada;

  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-sm font-semibold">Vista previa de {archivo.nombre}</h3>
        {archivo.monday && (
          <p className="text-sm text-slate-700">
            SEM {archivo.semana} de {archivo.anio} · {fmtDay(archivo.monday)} al {fmtDay(addDays(archivo.monday, 6))} ·{' '}
            {archivo.filas.length} filas · Total {fmtMoney(archivo.total)}
          </p>
        )}
      </div>

      {otraSemana && (
        <div role="status" className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          Ojo: abriste la subida desde la SEM {semNumber(esperada!)}, pero el archivo es de la SEM {archivo.semana}. Si lo
          guardas, quedará en la SEM {archivo.semana}.
        </div>
      )}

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
          Este archivo ya se subió para la SEM {archivo.semana} (lo cargó {activa.usuario} el {fmtDayText(activa.fechaCarga)}), así que no
          hay nada nuevo que guardar.
        </div>
      )}

      {puedeGuardar && activa && (
        <div role="status" className="rounded border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          Ojo: la SEM {archivo.semana} ya tiene abonos cargados (<b>{activa.archivo}</b>, subido por {activa.usuario} el{' '}
          {fmtDayText(activa.fechaCarga)}, por {fmtMoney(activa.monto)}). Si continúas, <b>se reemplazarán</b> por los de este archivo; la
          carga anterior se conservará en el historial.
        </div>
      )}

      {!conErrores && (
        <table className="mx-auto border-collapse bg-white">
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

      <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3">
        <button type="button" className={btnSecondary} disabled={guardando} onClick={onOtro}>
          Elegir otro archivo
        </button>
        <button type="button" className={btnSecondary} disabled={guardando} onClick={onCancelar}>
          Cancelar
        </button>
        {puedeGuardar && (
          <button type="button" className={btnPrimary} disabled={guardando} onClick={onGuardar}>
            {guardando ? 'Guardando…' : activa ? 'Reemplazar abonos' : 'Guardar abonos'}
          </button>
        )}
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
  const toast = useToast();
  const [anular, setAnular] = useState<{ id: number; motivo: string; enviando?: boolean; error?: string } | null>(null);

  async function confirmarAnulacion() {
    if (!anular || !anular.motivo.trim()) return;
    setAnular({ ...anular, enviando: true, error: undefined });
    try {
      await anularCarga(anular.id, usuario, anular.motivo.trim());
      const carga = data.find((c) => c.id === anular.id);
      setAnular(null);
      retry();
      onChanged();
      toast(carga ? `Se anuló la carga de la SEM ${carga.semana}. La semana quedó sin abonos.` : 'Se anuló la carga.');
    } catch (err) {
      setAnular({ ...anular, enviando: false, error: err instanceof Error ? err.message : 'No pudimos anular la carga. Inténtalo de nuevo.' });
    }
  }

  return (
    <div className="space-y-2">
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
        <td className={`${cell} text-center tabular-nums`}>{fmtDayText(c.fechaCarga)}</td>
        <td className={`${cell} text-center tabular-nums`}>{c.filas}</td>
        <td className={`${cell} text-right tabular-nums`}>{fmtMoney(c.monto)}</td>
        <td className={`${cell} text-center`}>
          <span
            className={`rounded px-2 py-0.5 text-xs font-semibold ${ESTADO_CLASE[c.estado]}`}
            title={c.estado === 'ANULADA' ? `Anulada por ${c.usuarioAnula} el ${fmtDayText(c.fechaAnula)}: ${c.motivoAnula}` : undefined}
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
