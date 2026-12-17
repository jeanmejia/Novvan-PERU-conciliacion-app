import type { FilaAbono } from '../api/abonos';
import { ABONOS, type AbonoConfig } from './abonosConfig';
import { sha256Hex } from './sha256';
import { isoWeekMonday, round2, semNumber } from './utils';
import type { ISODate } from '../types';

export const MAX_FILAS = 5000;
const MAX_ERRORES = 30;

/** A read file: rows ready to send, or the errors that prevent it. */
export interface ArchivoAbonos {
  nombre: string;
  hash: string;
  anio: number | null;
  semana: number | null;
  monday: ISODate | null;
  filas: FilaAbono[];
  total: number;
  /** Total per entity code. */
  porEntidad: Record<string, number>;
  errores: string[];
}

/** Uppercase, no accents, single spaces: "Nro Operación" -> "NRO OPERACION". */
const norm = (v: unknown) =>
  String(v ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();

const HEADERS = {
  anio: ['ANO', 'ANIO'],
  semana: ['SEMANA', 'SEM'],
  fecha: ['FECHA ABONO', 'FECHA'],
  nro: ['NRO OPERACION', 'NRO. OPERACION', 'NO OPERACION', 'N OPERACION', 'NUMERO OPERACION', 'NUMERO DE OPERACION'],
  importe: ['IMPORTE', 'MONTO'],
};
const ENTITY_HEADERS = ['OPERADOR', 'RETAILER', 'BANCO'];

const pad = (n: number) => String(n).padStart(2, '0');
const isEmpty = (v: unknown) => v === null || v === undefined || String(v).trim() === '';

const DAY_MS = 86_400_000;
/** Day 0 of Excel's 1900 date system (it counts 29/02/1900, which never existed, so serials from 61 on match this base). */
const EXCEL_EPOCH_1900 = Date.UTC(1899, 11, 30);
const EXCEL_EPOCH_1904 = Date.UTC(1904, 0, 1);

/** Excel serial, Date or "dd/mm/yyyy" text -> "dd/mm/yyyy", or null if it is not a real date. */
function toDdMmYyyy(v: unknown, date1904: boolean): string | null {
  let y: number, m: number, d: number;
  if (typeof v === 'number') {
    if (!Number.isFinite(v) || v < 61) return null;
    const dt = new Date((date1904 ? EXCEL_EPOCH_1904 : EXCEL_EPOCH_1900) + Math.floor(v) * DAY_MS);
    [y, m, d] = [dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate()];
  } else if (v instanceof Date) {
    [y, m, d] = [v.getFullYear(), v.getMonth() + 1, v.getDate()];
  } else {
    const s = String(v ?? '').trim();
    let r = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(s);
    if (r) [d, m, y] = [+r[1], +r[2], +r[3]];
    else if ((r = /^(\d{4})-(\d{2})-(\d{2})/.exec(s))) [y, m, d] = [+r[1], +r[2], +r[3]];
    else return null;
  }
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${pad(d)}/${pad(m)}/${y}`;
}

/** Number or text ("1,234.50", "1234,5", "S/ 1 234.50") -> number, or null. */
function toAmount(v: unknown): number | null {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  let s = String(v ?? '').replace(/[^\d.,-]/g, '');
  if (!s) return null;
  if (s.includes(',') && s.includes('.')) s = s.replace(/,/g, '');
  else if (s.includes(',')) s = s.replace(',', '.');
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const toInt = (v: unknown): number | null => {
  const n = typeof v === 'number' ? v : Number(String(v ?? '').trim());
  return Number.isInteger(n) ? n : null;
};

/** Reads and validates an abonos file (sheet "Abonos" of the template, or the first sheet). */
export async function leerArchivoAbonos(file: File, cfg: AbonoConfig): Promise<ArchivoAbonos> {
  const buffer = await file.arrayBuffer();
  const [mod, hash] = await Promise.all([import('xlsx'), sha256Hex(buffer)]);
  // Browsers get the ES module; the CommonJS build (Node, tests) puts everything under `default`
  const XLSX = (mod as unknown as { default?: typeof mod }).default ?? mod;
  const out: ArchivoAbonos = { nombre: file.name, hash, anio: null, semana: null, monday: null, filas: [], total: 0, porEntidad: {}, errores: [] };
  const fail = (msg: string) => {
    out.errores.push(msg);
    return out;
  };

  let wb: ReturnType<typeof XLSX.read>;
  try {
    wb = XLSX.read(buffer, { type: 'array' });
  } catch {
    return fail('No pudimos abrir el archivo. Asegúrate de que sea un Excel (.xlsx o .xls).');
  }
  const sheetName = wb.SheetNames.find((n) => norm(n) === 'ABONOS') ?? wb.SheetNames[0];
  const ws = sheetName ? wb.Sheets[sheetName] : undefined;
  if (!ws || !ws['!ref']) return fail('El archivo está vacío.');

  const firstRow = XLSX.utils.decode_range(ws['!ref']).s.r; // 0-based row of the header
  const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, { header: 1, raw: true, defval: null, blankrows: true });
  const header = (rows[0] ?? []).map(norm);

  // Columns by header name, so a moved column still works
  const col = (names: string[]) => header.findIndex((h) => names.includes(h));
  const idx = { anio: col(HEADERS.anio), semana: col(HEADERS.semana), fecha: col(HEADERS.fecha), nro: col(HEADERS.nro), importe: col(HEADERS.importe) };
  const entityIdx = header.findIndex((h) => ENTITY_HEADERS.includes(h));

  if (entityIdx >= 0 && header[entityIdx] !== cfg.columna) {
    const otra = Object.values(ABONOS).find((c) => c.columna === header[entityIdx]);
    return fail(`Este archivo tiene la columna ${header[entityIdx]}, así que parece ser de la pestaña "${otra?.pestana}". Súbelo ahí.`);
  }
  const faltan = [
    idx.anio < 0 && 'AÑO',
    idx.semana < 0 && 'SEMANA',
    idx.fecha < 0 && 'FECHA ABONO',
    idx.nro < 0 && 'NRO OPERACIÓN',
    idx.importe < 0 && 'IMPORTE',
    entityIdx < 0 && cfg.columna,
  ].filter(Boolean);
  if (faltan.length) {
    return fail(`Al archivo le faltan las columnas ${faltan.join(', ')}. Te recomendamos descargar la plantilla y pegar ahí los datos.`);
  }

  const codigos = new Map(cfg.entidades.map((e) => [e.codigo, e]));
  const semanas = new Set<string>();
  const date1904 = !!wb.Workbook?.WBProps?.date1904; // workbooks made with Excel for Mac may count from 1904
  let errores = 0;
  const error = (msg: string) => {
    if (++errores <= MAX_ERRORES) out.errores.push(msg);
  };

  rows.slice(1).forEach((r, i) => {
    if (!r || r.every(isEmpty)) return; // blank rows of the template
    const fila = firstRow + i + 2; // Excel row number
    const anio = toInt(r[idx.anio]);
    const semana = toInt(r[idx.semana]);
    const fecha = toDdMmYyyy(r[idx.fecha], date1904);
    const importe = toAmount(r[idx.importe]);
    const entidad = norm(r[entityIdx]);
    const nro = isEmpty(r[idx.nro]) ? '' : String(r[idx.nro]).trim();

    const problemas = [
      (anio === null || anio < 2020 || anio > 2100) && 'el año no es válido',
      (semana === null || semana < 1 || semana > 53) && 'la semana no es válida',
      !fecha && 'la fecha de abono no es válida',
      (importe === null || importe <= 0) && 'el importe debe ser un número mayor a cero',
      !codigos.has(entidad) && (entidad ? `"${entidad}" no es un ${cfg.singular} reconocido` : `falta indicar el ${cfg.singular}`),
      nro.length > 50 && 'el número de operación es demasiado largo (máximo 50 caracteres)',
    ].filter(Boolean);
    if (problemas.length) return error(`Fila ${fila}: ${problemas.join(', ')}.`);

    semanas.add(`${anio}-${semana}`);
    out.anio = anio;
    out.semana = semana;
    out.filas.push({ entidad, fechaabono: fecha!, nrooperacion: nro, importe: round2(importe!), fila });
    out.porEntidad[entidad] = round2((out.porEntidad[entidad] ?? 0) + importe!);
  });

  if (errores > MAX_ERRORES) out.errores.push(`… y ${errores - MAX_ERRORES} errores más.`);
  if (!out.filas.length && !errores) out.errores.push('El archivo no tiene abonos registrados.');
  if (out.filas.length > MAX_FILAS) out.errores.push(`El archivo tiene ${out.filas.length} filas y el máximo permitido es ${MAX_FILAS}.`);
  if (semanas.size > 1) {
    const lista = [...semanas].map((s) => `SEM ${s.split('-')[1]} de ${s.split('-')[0]}`).join(', ');
    out.errores.push(`El archivo tiene abonos de varias semanas (${lista}). Sube un archivo por cada semana.`);
  }
  if (semanas.size === 1 && out.anio !== null && out.semana !== null) {
    const monday = isoWeekMonday(out.anio, out.semana);
    if (semNumber(monday) !== out.semana) out.errores.push(`El año ${out.anio} no tiene semana ${out.semana}.`);
    else out.monday = monday;
  }
  out.total = round2(out.filas.reduce((a, f) => a + f.importe, 0));
  return out;
}
