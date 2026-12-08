"use client";

import { useEffect, type ReactNode } from "react";

export function Modal({
  abierto,
  titulo,
  onCerrar,
  children,
}: {
  abierto: boolean;
  titulo: string;
  onCerrar: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!abierto) return;
    function onKey(evento: KeyboardEvent) {
      if (evento.key === "Escape") onCerrar();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [abierto, onCerrar]);

  if (!abierto) return null;

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/55 p-4" onClick={onCerrar}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="titulo-modal"
        className="w-full max-w-lg rounded-2xl border border-line bg-card p-5 shadow-2xl"
        onClick={(evento) => evento.stopPropagation()}
      >
        <h2 id="titulo-modal" className="text-lg font-semibold text-foreground">
          {titulo}
        </h2>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}
