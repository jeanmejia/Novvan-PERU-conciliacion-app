import { useState } from 'react';
import { fetchDetalleCarga, type AbonoTipo } from '../api/abonos';
import { ABONOS } from '../lib/abonosConfig';
import { generarExcelAbonos, nombreDescarga } from '../lib/abonosExcel';
import { anioSemana, semNumber } from '../lib/utils';
import type { ISODate } from '../types';

function guardar(blob: Blob, nombre: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** "⬇ Descargar Excel" under the ABONOS indicator: the abonos of the week, in the format they were uploaded in. */
export function DescargarAbonos({ tipo, monday }: { tipo: AbonoTipo; monday: ISODate }) {
  const [estado, setEstado] = useState<{ bajando: boolean; error?: string }>({ bajando: false });
  const sem = semNumber(monday);

  async function descargar() {
    setEstado({ bajando: true });
    try {
      const cfg = ABONOS[tipo];
      const detalle = await fetchDetalleCarga(tipo, anioSemana(monday), sem);
      if (!detalle) throw new Error(`La SEM ${sem} ya no tiene abonos cargados.`);
      guardar(await generarExcelAbonos(cfg, detalle), nombreDescarga(cfg, detalle));
      setEstado({ bajando: false });
    } catch (err) {
      setEstado({ bajando: false, error: err instanceof Error ? err.message : 'No pudimos descargar el archivo.' });
    }
  }

  return (
    <>
      <button
        type="button"
        title={`Descargar el Excel de abonos de la SEM ${sem}`}
        disabled={estado.bajando}
        onClick={descargar}
        className="rounded px-1.5 py-0.5 text-sm font-medium text-sem underline-offset-2 hover:underline disabled:cursor-wait disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sem"
      >
        <span aria-hidden="true">⬇</span> {estado.bajando ? 'Preparando el Excel…' : 'Descargar Excel'}
      </button>
      {estado.error && (
        <p role="alert" className="mt-1 text-xs text-red-700">
          No se pudo descargar: {estado.error}
        </p>
      )}
    </>
  );
}
