interface Props {
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  /** What is being loaded, for the messages (with its article, default "las ventas"). */
  what?: string;
}

export function ApiStatus({ loading, error, onRetry, what = "las ventas" }: Props) {
  return (
    <>
      {loading && (
        <p role="status" className="text-sm text-slate-600">
          Cargando {what}…
        </p>
      )}
      {error && (
        <div role="alert" className="flex items-center gap-3 text-sm text-red-700">
          <span>No se pudieron cargar {what}: {error}</span>
          <button onClick={onRetry} className="rounded border border-red-300 bg-white px-3 py-1 hover:bg-red-50">
            Reintentar
          </button>
        </div>
      )}
    </>
  );
}