import type { Cell, ColKind, HeadCell } from '../components/GroupedTable';
import { fromISO } from './utils';

/**
 * Excel file (.xlsx) with the same tables shown on screen: grouped headers with their colors, borders and
 * number formats. SheetJS (community) drops the styles when it writes a workbook, so it only builds the
 * container and the XML of the sheets and styles is written here (see also abonosExcel.ts).
 */
export interface HojaExcel {
  nombre: string;
  head: HeadCell[][];
  cols: ColKind[];
  rows: Cell[][];
  footer?: Cell[];
  /** Columns that stay in place when scrolling sideways. */
  fijas: number;
}

const DAY_MS = 86_400_000;
const EXCEL_EPOCH_1900 = Date.UTC(1899, 11, 30);
const NS = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** 0 -> "A", 27 -> "AB". */
const letra = (c: number): string => (c >= 26 ? letra(Math.floor(c / 26) - 1) : '') + String.fromCharCode(65 + (c % 26));
const ref = (r: number, c: number) => `${letra(c)}${r + 1}`;

// Same colors as tailwind.config.js; anything else is left white
const RELLENOS = [
  ['bg-soft-green', 'E2EFDA'],
  ['bg-soft-blue', 'B4C6E7'],
  ['bg-slate-100', 'F1F5F9'],
  ['bg-rv-cc', 'C00000'],
  ['bg-rv-cc-soft', 'FBE0E0'],
  ['bg-rv-cosac', '6B7280'],
  ['bg-rv-cosac-soft', 'E5E7EB'],
  ['bg-yape', '742384'],
  ['bg-yape-soft', 'EFE1F2'],
  ['bg-plin', '20A8B0'],
  ['bg-plin-soft', 'DDF3F4'],
] as const;
const FMT_SOLES = 164;
const FMT_FECHA = 165;
const FORMATO: Record<ColKind, number> = {
  text: 0,
  shortDate: FMT_FECHA,
  date: FMT_FECHA,
  qty: 3, // #,##0
  money: 4, // #,##0.00
  moneyBold: FMT_SOLES,
  total: FMT_SOLES,
  diff: FMT_SOLES,
  pct: 9, // 0%
  pctBold: 9,
};
const ANCHO: Record<ColKind, number> = { text: 12, shortDate: 17, date: 17, qty: 11, money: 16, moneyBold: 18, total: 18, diff: 18, pct: 7, pctBold: 7 };

/** Collects the cell styles in use; `id` returns the index each cell refers to. */
function crearEstilos() {
  const xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
  return {
    id(fmt: number, negrita: boolean, clase: string, alinear: 'center' | 'right'): number {
      const clases = clase.split(' ');
      const relleno = RELLENOS.findIndex(([c]) => clases.includes(c));
      const fuente = clases.includes('text-white') ? 2 : negrita ? 1 : 0; // white is only used in headers: always bold
      const xf =
        `<xf numFmtId="${fmt}" fontId="${fuente}" fillId="${relleno < 0 ? 0 : relleno + 2}" borderId="1" xfId="0" ` +
        `applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="${alinear}" vertical="center"/></xf>`;
      const i = xfs.indexOf(xf);
      return i >= 0 ? i : xfs.push(xf) - 1;
    },
    xml(): string {
      const fuente = (b: string, color = '') => `<font>${b}<sz val="10"/>${color}<name val="Calibri"/><family val="2"/></font>`;
      const lado = (l: string) => `<${l} style="thin"><color rgb="FF94A3B8"/></${l}>`;
      // The first two fills are reserved by Excel
      const rellenos = RELLENOS.map(([, rgb]) => `<fill><patternFill patternType="solid"><fgColor rgb="FF${rgb}"/><bgColor indexed="64"/></patternFill></fill>`).join('');
      return (
        `${XML}<styleSheet xmlns="${NS}">` +
        `<numFmts count="2"><numFmt numFmtId="${FMT_SOLES}" formatCode="&quot;S/&quot;\\ #,##0.00"/><numFmt numFmtId="${FMT_FECHA}" formatCode="[$-280A]ddd\\ dd/mm/yyyy"/></numFmts>` +
        `<fonts count="3">${fuente('')}${fuente('<b/>')}${fuente('<b/>', '<color rgb="FFFFFFFF"/>')}</fonts>` +
        `<fills count="${RELLENOS.length + 2}"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>${rellenos}</fills>` +
        `<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>${['left', 'right', 'top', 'bottom'].map(lado).join('')}<diagonal/></border></borders>` +
        `<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>` +
        `<cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs>` +
        `<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`
      );
    },
  };
}

function celda(r: number, c: number, s: number, v: number | string | null): string {
  if (v === null || v === '') return `<c r="${ref(r, c)}" s="${s}"/>`;
  if (typeof v === 'number') return `<c r="${ref(r, c)}" s="${s}"><v>${v}</v></c>`;
  return `<c r="${ref(r, c)}" s="${s}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`;
}

/** Value as Excel stores it: dates as serial numbers and percentages as fractions, so they can be used in formulas. */
function valorExcel(kind: ColKind, v: Cell): number | string | null {
  if ((kind === 'pct' || kind === 'pctBold') && typeof v === 'number') return v / 100;
  if ((kind === 'date' || kind === 'shortDate') && typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
    return (fromISO(v).getTime() - EXCEL_EPOCH_1900) / DAY_MS;
  }
  return v;
}

function hojaXml({ head, cols, rows, footer, fijas }: HojaExcel, estilos: ReturnType<typeof crearEstilos>): string {
  const nCols = cols.length;
  const uniones: string[] = [];
  // Header: places each cell in the first free column, like the browser does with colSpan and rowSpan
  const cabecera = head.map(() => new Array<string | undefined>(nCols));
  head.forEach((fila, r) => {
    let c = 0;
    for (const h of fila) {
      while (cabecera[r][c] !== undefined) c++;
      const ancho = h.colSpan ?? 1;
      const alto = h.rowSpan ?? 1;
      const s = estilos.id(0, true, h.className, 'center');
      for (let i = r; i < r + alto; i++) for (let j = c; j < c + ancho; j++) cabecera[i][j] = celda(i, j, s, i === r && j === c ? h.label : null);
      if (ancho > 1 || alto > 1) uniones.push(`<mergeCell ref="${ref(r, c)}:${ref(r + alto - 1, c + ancho - 1)}"/>`);
      c += ancho;
    }
  });

  const cuerpo = [...rows, ...(footer ? [footer] : [])].map((fila, i) => {
    const r = head.length + i;
    const pie = i === rows.length; // totals row: bold, gray and with "S/" in every amount
    return fila.map((v, c) => {
      const kind = cols[c];
      const fmt = pie && kind === 'money' ? FMT_SOLES : FORMATO[kind];
      const derecha = FORMATO[kind] === 4 || FORMATO[kind] === FMT_SOLES;
      const s = estilos.id(fmt, pie || kind === 'moneyBold' || kind === 'pctBold', pie ? 'bg-slate-100' : '', derecha ? 'right' : 'center');
      return celda(r, c, s, valorExcel(kind, v));
    });
  });

  // Text columns grow with their longest value (e.g. the DEL / AL range)
  const anchos = cols.map((k, c) => (k === 'text' ? Math.max(ANCHO.text, ...rows.map((f) => String(f[c] ?? '').length + 2)) : ANCHO[k]));
  const filas = [...cabecera, ...cuerpo].map((cs, r) => `<row r="${r + 1}">${cs.join('')}</row>`).join('');
  const inicio = ref(head.length, fijas);
  return (
    `${XML}<worksheet xmlns="${NS}"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>` +
    `<dimension ref="A1:${ref(head.length + cuerpo.length - 1, nCols - 1)}"/>` +
    `<sheetViews><sheetView showGridLines="0" workbookViewId="0"><pane xSplit="${fijas}" ySplit="${head.length}" topLeftCell="${inicio}" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>` +
    `<cols>${anchos.map((w, c) => `<col min="${c + 1}" max="${c + 1}" width="${w}" customWidth="1"/>`).join('')}</cols>` +
    `<sheetData>${filas}</sheetData>` +
    (uniones.length ? `<mergeCells count="${uniones.length}">${uniones.join('')}</mergeCells>` : '') +
    `<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/></worksheet>`
  );
}

export async function generarExcelTablas(hojas: HojaExcel[]): Promise<Blob> {
  const mod = await import('xlsx');
  const XLSX = (mod as unknown as { default?: typeof mod }).default ?? mod;
  const libro = XLSX.utils.book_new();
  hojas.forEach((h) => XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet([['']]), h.nombre));
  const zip = XLSX.CFB.read(new Uint8Array(XLSX.write(libro, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer), { type: 'array' });

  const escribir = (ruta: string, xml: string) => {
    const parte = XLSX.CFB.find(zip, ruta);
    if (!parte) throw new Error('No pudimos armar el archivo de Excel.');
    const bytes = new TextEncoder().encode(xml);
    parte.content = bytes as unknown as typeof parte.content;
    parte.size = bytes.length;
  };
  const estilos = crearEstilos();
  hojas.forEach((h, i) => escribir(`/xl/worksheets/sheet${i + 1}.xml`, hojaXml(h, estilos)));
  escribir('/xl/styles.xml', estilos.xml()); // after the sheets: they register the styles

  const out = XLSX.CFB.write(zip, { fileType: 'zip', type: 'array', compression: true }) as ArrayBuffer | number[];
  return new Blob([out instanceof ArrayBuffer ? out : new Uint8Array(out)], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}
