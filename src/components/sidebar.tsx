"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Building2,
  CalendarDays,
  Flag,
  HardHat,
  LayoutDashboard,
  LogOut,
  Settings,
  Tablet,
  X,
} from "lucide-react";
import { getBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { cn } from "@/lib/ui";
import { Marca } from "./marca";

const ENLACES = [
  { href: "/", etiqueta: "Resumen", icono: LayoutDashboard },
  { href: "/asistencia", etiqueta: "Asistencia", icono: CalendarDays },
  { href: "/trabajadores", etiqueta: "Trabajadores", icono: HardHat },
  { href: "/obras", etiqueta: "Obras", icono: Building2 },
  { href: "/festivos", etiqueta: "Festivos", icono: Flag },
  { href: "/configuracion", etiqueta: "Configuración", icono: Settings },
];

export function Sidebar({ abierto, onCerrar }: { abierto: boolean; onCerrar: () => void }) {
  const pathname = usePathname();
  const router = useRouter();

  async function salir() {
    if (!isSupabaseConfigured()) return;
    await getBrowserClient().auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <>
      {abierto ? (
        <button
          type="button"
          className="fixed inset-0 z-30 bg-black/45 lg:hidden"
          aria-label="Cerrar menú"
          onClick={onCerrar}
        />
      ) : null}
      <aside
        className={cn(
          "fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-line bg-card transition-transform lg:static lg:translate-x-0",
          abierto ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-4 py-4">
          <Marca />
          <button
            type="button"
            className="grid h-10 w-10 place-items-center rounded-lg border border-line lg:hidden"
            onClick={onCerrar}
            aria-label="Cerrar menú"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <nav className="flex flex-1 flex-col gap-1 p-3">
          {ENLACES.map((enlace) => {
            const activo = enlace.href === "/" ? pathname === "/" : pathname.startsWith(enlace.href);
            const Icono = enlace.icono;
            return (
              <Link
                key={enlace.href}
                href={enlace.href}
                aria-current={activo ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium",
                  activo ? "bg-brand text-brand-foreground" : "text-foreground hover:bg-brand-soft",
                )}
              >
                <Icono className="h-4 w-4" />
                {enlace.etiqueta}
              </Link>
            );
          })}
        </nav>
        <div className="border-t border-line p-3">
          <Link
            href="/kiosco"
            className="flex min-h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold text-foreground hover:bg-brand-soft"
          >
            <Tablet className="h-4 w-4" />
            Abrir kiosco
          </Link>
          {isSupabaseConfigured() ? (
            <button
              type="button"
              onClick={() => void salir()}
              className="mt-1 flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-sm font-semibold text-foreground hover:bg-brand-soft"
            >
              <LogOut className="h-4 w-4" />
              Cerrar sesión
            </button>
          ) : null}
        </div>
      </aside>
    </>
  );
}
