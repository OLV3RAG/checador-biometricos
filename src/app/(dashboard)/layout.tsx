"use client";

import { useState } from "react";
import { usePathname } from "next/navigation";
import { Aviso } from "@/components/page-header";
import { Sidebar } from "@/components/sidebar";
import { Topbar } from "@/components/topbar";
import { useDatos } from "@/context/DataContext";
import { useEmpresa } from "@/context/EmpresaContext";

export default function DashboardLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [menuRuta, setMenuRuta] = useState<string | null>(null);
  const abierto = menuRuta === pathname;
  const { aviso, mode, ready } = useDatos();
  const empresa = useEmpresa();

  return (
    <div className="flex min-h-full flex-1">
      <Sidebar abierto={abierto} onCerrar={() => setMenuRuta(null)} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar onMenu={() => setMenuRuta(pathname)} />
        <main className="flex-1 px-4 py-5 md:px-8 md:py-7">
          {ready && mode === "fallback" && !aviso && !empresa.aviso ? (
            <p className="mb-4 text-xs text-muted">
              Datos de demostración en este navegador. Conecta Supabase para persistir en la nube.
            </p>
          ) : null}
          <Aviso texto={empresa.aviso} />
          <Aviso texto={aviso} />
          {children}
        </main>
      </div>
    </div>
  );
}
