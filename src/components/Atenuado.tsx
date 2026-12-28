import { useRef, type ReactNode } from 'react';

/** Gray outline of the indicators and the weekly table, while the first data arrives. */
function Esqueleto() {
  const barra = 'animate-pulse rounded bg-slate-200';
  return (
    <div role="status" className="space-y-5">
      <span className="sr-only">Cargando la información…</span>
      <div aria-hidden="true" className="mx-auto grid max-w-4xl divide-y divide-slate-200 rounded-lg border border-slate-200 bg-white sm:grid-cols-3 sm:divide-x sm:divide-y-0">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-1.5 px-3 py-1.5">
            <div className={`h-2.5 w-24 ${barra}`} />
            <div className={`h-4 w-32 ${barra}`} />
          </div>
        ))}
      </div>
      <div aria-hidden="true" className="space-y-1.5 rounded border border-slate-200 bg-white p-3">
        <div className={`h-8 ${barra}`} />
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={`h-6 ${barra} opacity-60`} />
        ))}
      </div>
    </div>
  );
}

/**
 * While new data loads, keeps showing the previous content dimmed instead of blanking it,
 * so the page does not jump when the week changes. On the first load there is nothing to keep:
 * it shows a gray outline of the page instead.
 */
export function Atenuado({ loading, children }: { loading: boolean; children: ReactNode }) {
  const anterior = useRef<ReactNode>(null);
  if (!loading) anterior.current = children;
  if (loading && anterior.current === null) return <Esqueleto />;
  return (
    <div aria-busy={loading} className={`transition-opacity ${loading ? 'pointer-events-none opacity-50' : ''}`}>
      {loading && <span className="sr-only">Actualizando…</span>}
      {loading ? anterior.current : children}
    </div>
  );
}
