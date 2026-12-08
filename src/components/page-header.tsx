import type { ReactNode } from "react";

export function PageHeader({
  titulo,
  descripcion,
  acciones,
}: {
  titulo: string;
  descripcion?: string;
  acciones?: ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground md:text-3xl">{titulo}</h1>
        {descripcion ? <p className="mt-1 max-w-2xl text-sm text-muted">{descripcion}</p> : null}
      </div>
      {acciones ? <div className="flex flex-wrap gap-2">{acciones}</div> : null}
    </div>
  );
}

export function Aviso({ texto }: { texto: string | null }) {
  if (!texto) return null;
  return (
    <p className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:border-amber-300/30 dark:bg-amber-300/10 dark:text-amber-100">
      {texto}
    </p>
  );
}

export function Metrica({
  etiqueta,
  valor,
  detalle,
}: {
  etiqueta: string;
  valor: string;
  detalle?: string;
}) {
  return (
    <article className="rounded-2xl border border-line bg-card p-4">
      <p className="text-sm font-medium text-muted">{etiqueta}</p>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-foreground tabular-nums">{valor}</p>
      {detalle ? <p className="mt-1 text-xs text-muted">{detalle}</p> : null}
    </article>
  );
}

export function Cargando() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
      {Array.from({ length: 5 }, (_, indice) => (
        <div key={indice} className="h-28 animate-pulse rounded-2xl border border-line bg-card" />
      ))}
    </div>
  );
}
