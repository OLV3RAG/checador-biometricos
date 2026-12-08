"use client";

import { useEmpresa } from "@/context/EmpresaContext";

export function Marca({ detalle = "Control de asistencia" }: { detalle?: string }) {
  const { empresa, ready } = useEmpresa();

  if (!ready) {
    return <div className="h-11 w-44 animate-pulse rounded-lg bg-line" aria-hidden="true" />;
  }

  const inicial = empresa.nombre_comercial.trim().charAt(0).toUpperCase() || "•";

  return (
    <div className="flex min-w-0 items-center gap-3">
      {empresa.logo_url ? (
        // El logotipo lo sube la constructora; puede ser data URL o archivo del bucket público.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={empresa.logo_url}
          alt={empresa.nombre_comercial}
          className="h-11 w-11 shrink-0 rounded-lg bg-white object-contain p-1"
        />
      ) : (
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-lg bg-brand text-lg font-semibold text-brand-foreground">
          {inicial}
        </span>
      )}
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-foreground">{empresa.nombre_comercial}</p>
        <p className="truncate text-xs text-muted">{detalle}</p>
      </div>
    </div>
  );
}
