/** One source of data of a view: the sales or the abonos. */
interface Fuente {
  /** What is loaded, with its article: "las ventas". */
  que: string;
  error: string | null;
  reintentar: () => void;
}

/** "Failed to fetch" and HTTP errors in plain words; the API's own messages are already meant for the user. */
export function mensajeAmigable(error: string): string {
  if (/failed to fetch|networkerror|load failed|network request failed/i.test(error)) {
    return 'No hay conexión con el servidor. Revisa tu conexión a internet o la VPN.';
  }
  if (/error 5\d\d/i.test(error)) return 'El servidor tuvo un problema al responder.';
  if (/error 40[34]/i.test(error)) return 'El servicio no está disponible en este momento.';
  return error;
}

const unir = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} y ${xs[xs.length - 1]}` : xs[0]);

/**
 * One notice for every source that failed, with a single "Reintentar" for all of them.
 * The technical message stays available under "Ver detalle" for whoever reports the problem.
 */
export function ApiStatus({ fuentes }: { fuentes: Fuente[] }) {
  const fallidas = fuentes.filter((f): f is Fuente & { error: string } => f.error !== null);
  if (!fallidas.length) return null;
  const motivos = [...new Set(fallidas.map((f) => mensajeAmigable(f.error)))];
  const tecnicos = fallidas.filter((f) => mensajeAmigable(f.error) !== f.error);

  return (
    <div role="alert" className="flex flex-wrap items-start gap-x-4 gap-y-2 rounded border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-800">
      <div className="flex-1">
        <p>
          <span className="font-semibold">No pudimos cargar {unir(fallidas.map((f) => f.que))}.</span> {motivos.join(' ')}
        </p>
        {tecnicos.length > 0 && (
          <details className="mt-1 text-xs text-red-700">
            <summary className="cursor-pointer">Ver detalle</summary>
            {tecnicos.map((f) => (
              <p key={f.que}>
                {f.que}: {f.error}
              </p>
            ))}
          </details>
        )}
      </div>
      <button
        type="button"
        onClick={() => fallidas.forEach((f) => f.reintentar())}
        className="rounded border border-red-300 bg-white px-3 py-1 font-medium hover:bg-red-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700"
      >
        Reintentar
      </button>
    </div>
  );
}
