import type { DetalleCarga } from '../api/abonos';
import type { AbonoConfig } from './abonosConfig';

/**
 * Rebuilds the abonos file of a week on top of the tab's template (public/plantillas), so the download
 * has the same sheets, columns, styles and dropdowns as the file that was uploaded.
 *
 * The rows are written straight into the XML of the "Abonos" sheet: SheetJS (community) drops the
 * styles and data validations when it writes a workbook, so the template is edited inside its zip instead.
 */

const SHEET = '/xl/worksheets/sheet1.xml'; // "Abonos", first sheet of the three templates
const COLS = ['A', 'B', 'C', 'D', 'E', 'F']; // AÑO | SEMANA | FECHA ABONO | NRO OPERACIÓN | IMPORTE | <entidad>
/** Blank rows the template keeps after the data, with their formats, ready to type more abonos. */
const FILAS_PLANTILLA = 500;

const DAY_MS = 86_400_000;
const EXCEL_EPOCH_1900 = Date.UTC(1899, 11, 30);

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** "24/11/2026" -> Excel serial date (46350). */
function serial(ddmmyyyy: string): number | null {
  const r = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(ddmmyyyy.trim());
  if (!r) return null;
  return (Date.UTC(+r[3], +r[2] - 1, +r[1]) - EXCEL_EPOCH_1900) / DAY_MS;
}

type Valor = number | string | null;

function celda(ref: string, estilo: string, v: Valor): string {
  const s = estilo ? ` s="${estilo}"` : '';
  if (v === null || v === '') return `<c r="${ref}"${s}/>`;
  if (typeof v === 'number') return `<c r="${ref}"${s}><v>${v}</v></c>`;
  return `<c r="${ref}"${s} t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
}

/** Fills the "Abonos" sheet XML of the template with the rows of the upload. */
export function llenarHoja(xml: string, detalle: DetalleCarga): string {
  // Styles of the data cells, from the first empty row of the template
  const fila2 = /<row r="2"[^>]*>([\s\S]*?)<\/row>/.exec(xml)?.[1] ?? '';
  const estilos = COLS.map((c) => new RegExp(`<c r="${c}2"[^>]*?s="(\\d+)"`).exec(fila2)?.[1] ?? '');
  const atributos = /<row r="2"([^>]*)>/.exec(xml)?.[1].replace(/\s*r="2"/, '') ?? '';

  const filas = [...detalle.filas].sort((a, b) => a.fila - b.fila);
  const total = Math.max(filas.length, FILAS_PLANTILLA);
  let cuerpo = '';
  for (let i = 0; i < total; i++) {
    const r = i + 2;
    const f = filas[i];
    const valores: Valor[] = f
      ? [detalle.anio, detalle.semana, serial(f.fechaabono) ?? f.fechaabono, f.nrooperacion, f.importe, f.entidad]
      : COLS.map(() => null);
    cuerpo += `<row r="${r}"${atributos}>${COLS.map((c, j) => celda(`${c}${r}`, estilos[j], valores[j])).join('')}</row>`;
  }

  return xml
    .replace(/(<sheetData>[\s\S]*?<\/row>)[\s\S]*<\/sheetData>/, `$1${cuerpo}</sheetData>`) // keeps the header row
    .replace(/<dimension ref="[^"]*"\/>/, `<dimension ref="A1:F${total + 1}"/>`);
}

/** Excel file (.xlsx) of the upload, on top of the tab's template. */
export async function generarExcelAbonos(cfg: AbonoConfig, detalle: DetalleCarga): Promise<Blob> {
  const [mod, res] = await Promise.all([import('xlsx'), fetch(cfg.plantilla)]);
  if (!res.ok) throw new Error('No pudimos obtener la plantilla de abonos.');
  const XLSX = (mod as unknown as { default?: typeof mod }).default ?? mod;
  const zip = XLSX.CFB.read(new Uint8Array(await res.arrayBuffer()), { type: 'array' });
  const hoja = XLSX.CFB.find(zip, SHEET);
  if (!hoja?.content) throw new Error('La plantilla de abonos no tiene la hoja "Abonos".');

  // CFB may hold the content as a plain array instead of a Uint8Array
  const xml = new TextDecoder().decode(new Uint8Array(hoja.content as ArrayLike<number>));
  hoja.content = new TextEncoder().encode(llenarHoja(xml, detalle)) as unknown as typeof hoja.content;
  hoja.size = (hoja.content as Uint8Array).length;
  const out = XLSX.CFB.write(zip, { fileType: 'zip', type: 'array', compression: true }) as ArrayBuffer | number[];
  return new Blob([out instanceof ArrayBuffer ? out : new Uint8Array(out)], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

/** Name of the download: the name it was uploaded with, as .xlsx. */
export function nombreDescarga(cfg: AbonoConfig, detalle: DetalleCarga): string {
  const base = detalle.archivo.replace(/\.(xlsx|xls|xlsm)$/i, '').trim();
  return `${base || `Abonos_${cfg.tipo}_${detalle.anio}_S${detalle.semana}`}.xlsx`;
}
