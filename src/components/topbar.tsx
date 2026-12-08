"use client";

import { Menu, Moon, Sun } from "lucide-react";
import { useDatos } from "@/context/DataContext";
import { useTheme } from "@/context/ThemeContext";
import { formatoFechaLarga } from "@/lib/dates";
import { useAhora } from "@/hooks/use-tiempo";

export function Topbar({ onMenu }: { onMenu: () => void }) {
  const { alternar } = useTheme();
  const { mode, ready } = useDatos();
  const ahora = useAhora(60_000);

  return (
    <header className="flex items-center gap-3 border-b border-line bg-card px-4 py-3 md:px-8">
      <button
        type="button"
        className="grid h-11 w-11 place-items-center rounded-lg border border-line lg:hidden"
        onClick={onMenu}
        aria-label="Abrir menú"
      >
        <Menu className="h-5 w-5" />
      </button>
      <p className="truncate text-sm font-medium text-foreground">
        {ahora ? formatoFechaLarga(ahora) : "Cargando fecha…"}
      </p>
      <div className="ml-auto flex items-center gap-2">
        {ready && mode === "fallback" ? (
          <span className="hidden rounded-full border border-line px-3 py-1 text-xs font-semibold text-muted sm:inline">
            Modo local
          </span>
        ) : null}
        <button
          type="button"
          onClick={alternar}
          className="grid h-11 w-11 place-items-center rounded-lg border border-line"
          aria-label="Cambiar tema"
        >
          <Sun className="hidden h-4 w-4 dark:block" />
          <Moon className="h-4 w-4 dark:hidden" />
        </button>
      </div>
    </header>
  );
}
