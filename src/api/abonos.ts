import { fmtShort } from '../lib/utils';
import type { ISODate } from '../types';
import { call, parseNumber, toISODate } from './common';

/** RED = Red de recargas, RVB = RV Bancos, OB = Operadores de bus. */
export type AbonoTipo = 'RED' | 'RVB' | 'OB';

const C = 'ApiRestAbono_cargas';
type Raw = Record<string, string | number | null>;
const str = (v: Raw[string]) => (v === null || v === undefined ? '' : String(v));
const num = (v: Raw[string]) => parseNumber(str(v));
const range = (from: ISODate, to: ISODate) => ({ fechainicio: fmtShort(from), fechafin: fmtShort(to) });

/** Uploaded abonos of one week and entity (operator, retailer or bank), active uploads only. */
export interface AbonoEntidad {
  monday: ISODate;
  /** Frontend key of the entity (CLAVE_APP), e.g. 'interbank', 'futuro'. */
  clave: string;
  importe: number;
}

export async function fetchAbonosEntidad(tipo: AbonoTipo, from: ISODate, to: ISODate, signal?: AbortSignal): Promise<AbonoEntidad[]> {
  const rows = await call<Raw>(`${C}/getAbonosEntidadByDate`, { tipo, ...range(from, to) }, { signal, emptyOk: true });
  return rows.map((r) => ({ monday: toISODate(str(r.FECHA_INI_SEM)), clave: str(r.CLAVE_APP), importe: num(r.IMPORTE) }));
}

const TIPOS: AbonoTipo[] = ['OB', 'RED', 'RVB'];

/**
 * Resumen: abonos of each tab per week, as AbonoEntidad rows whose `clave` is the tab ('OB' | 'RED' | 'RVB').
 * A tab without an active upload that week has no row (the API sends NULL, not 0).
 */
export async function fetchResumenAbonos(from: ISODate, to: ISODate, signal?: AbortSignal): Promise<AbonoEntidad[]> {
  const rows = await call<Raw>(`${C}/getResumenAbonosByDate`, range(from, to), { signal, emptyOk: true });
  return rows.flatMap((r) => {
    const monday = toISODate(str(r.FECHA_INI_SEM));
    return TIPOS.filter((t) => str(r[`ABONOS_${t}`]) !== '').map((t) => ({ monday, clave: t, importe: num(r[`ABONOS_${t}`]) }));
  });
}

export type EstadoCarga = 'ACTIVA' | 'REEMPLAZADA' | 'ANULADA';
export interface Carga {
  id: number;
  anio: number;
  semana: number;
  monday: ISODate;
  archivo: string;
  usuario: string;
  fechaCarga: string; // "dd/mm/yyyy hh:mi", as sent by the API
  filas: number;
  monto: number;
  estado: EstadoCarga;
  usuarioAnula: string;
  fechaAnula: string;
  motivoAnula: string;
}

export async function fetchHistorial(tipo: AbonoTipo, from: ISODate, to: ISODate, signal?: AbortSignal): Promise<Carga[]> {
  const rows = await call<Raw>(`${C}/getHistorialCargas`, { tipo, ...range(from, to) }, { signal, emptyOk: true });
  return rows.map((r) => ({
    id: num(r.ID_CARGA),
    anio: num(r.ANIO),
    semana: num(r.SEMANA),
    monday: toISODate(str(r.FECHA_INI_SEM)),
    archivo: str(r.NOMBRE_ARCHIVO),
    usuario: str(r.USUARIO),
    fechaCarga: str(r.FECHA_CARGA),
    filas: num(r.FILAS),
    monto: num(r.MONTO_TOTAL),
    estado: str(r.ESTADO) as EstadoCarga,
    usuarioAnula: str(r.USUARIO_ANULA),
    fechaAnula: str(r.FECHA_ANULA),
    motivoAnula: str(r.MOTIVO_ANULA),
  }));
}

export interface CargaActiva {
  id: number;
  archivo: string;
  hash: string;
  usuario: string;
  fechaCarga: string;
  filas: number;
  monto: number;
}

/** Active upload of a week, or null if the week has no abonos yet. */
export async function fetchCargaActiva(tipo: AbonoTipo, anio: number, semana: number): Promise<CargaActiva | null> {
  const [r] = await call<Raw>(`${C}/getCargaActiva`, { tipo, anio, semana }, { emptyOk: true });
  if (!r) return null;
  return {
    id: num(r.ID_CARGA),
    archivo: str(r.NOMBRE_ARCHIVO),
    hash: str(r.HASH_ARCHIVO).toLowerCase(),
    usuario: str(r.USUARIO),
    fechaCarga: str(r.FECHA_CARGA),
    filas: num(r.FILAS),
    monto: num(r.MONTO_TOTAL),
  };
}

/** Rows of the active upload of a week, in the order of the file, to rebuild it as an Excel file. */
export interface DetalleCarga {
  archivo: string;
  anio: number;
  semana: number;
  filas: FilaAbono[];
}

/** Active upload of a week with its rows, or null if the week has no abonos. */
export async function fetchDetalleCarga(tipo: AbonoTipo, anio: number, semana: number): Promise<DetalleCarga | null> {
  const rows = await call<Raw>(`${C}/getDetalleCarga`, { tipo, anio, semana }, { emptyOk: true });
  if (!rows.length) return null;
  return {
    archivo: str(rows[0].NOMBRE_ARCHIVO),
    anio: num(rows[0].ANIO),
    semana: num(rows[0].SEMANA),
    filas: rows.map((r) => ({
      entidad: str(r.ENTIDAD),
      fechaabono: str(r.FECHA_ABONO),
      nrooperacion: str(r.NRO_OPERACION),
      importe: num(r.IMPORTE),
      fila: num(r.FILA_EXCEL),
    })),
  };
}

/** One row of the XLS, already validated. */
export interface FilaAbono {
  entidad: string;
  fechaabono: string; // dd/mm/yyyy
  nrooperacion: string;
  importe: number;
  fila: number; // Excel row number
}

export interface NuevaCarga {
  tipo: AbonoTipo;
  anio: number;
  semana: number;
  nombrearchivo: string;
  hash: string;
  usuario: string;
  filas: FilaAbono[];
}

export async function registrarCarga(carga: NuevaCarga): Promise<{ id: number; filas: number; monto: number; reemplazo: boolean }> {
  const [r] = await call<Raw>(`${C}/registrarCarga`, carga);
  return { id: num(r.ID_CARGA), filas: num(r.FILAS), monto: num(r.MONTO_TOTAL), reemplazo: str(r.ID_CARGA_ANTERIOR) !== '' };
}

export async function anularCarga(id: number, usuario: string, motivo: string): Promise<void> {
  await call<Raw>(`${C}/anularCarga`, { idcarga: id, usuario, motivo });
}
