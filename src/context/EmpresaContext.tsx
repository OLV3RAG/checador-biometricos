"use client";

import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { EmpresaConfig } from "@/types/database";
import { actualizarFavicon, aplicarMarca } from "@/lib/color";
import { archivoADataUrl } from "@/lib/imagen";
import { guardarEmpresa, leerEmpresa } from "@/lib/data/persist";
import { EMPRESA_INICIAL } from "@/lib/data/seed";
import { cargarEmpresaRemota, guardarEmpresaRemota, subirLogo } from "@/lib/data/remote";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export type ModoDatos = "supabase" | "fallback";

interface EmpresaContexto {
  empresa: EmpresaConfig;
  ready: boolean;
  mode: ModoDatos;
  aviso: string | null;
  updateEmpresa: (patch: Partial<EmpresaConfig>) => Promise<void>;
  uploadLogo: (archivo: File) => Promise<void>;
}

const EmpresaContext = createContext<EmpresaContexto | null>(null);

export function EmpresaProvider({ children }: { children: ReactNode }) {
  const [empresa, setEmpresa] = useState<EmpresaConfig>(EMPRESA_INICIAL);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<ModoDatos>("fallback");
  const [aviso, setAviso] = useState<string | null>(null);
  const empresaRef = useRef(empresa);
  const modeRef = useRef<ModoDatos>("fallback");

  useEffect(() => {
    let vivo = true;

    async function cargar() {
      if (isSupabaseConfigured()) {
        try {
          const remota = await cargarEmpresaRemota();
          if (!vivo) return;
          modeRef.current = "supabase";
          empresaRef.current = remota;
          setMode("supabase");
          setEmpresa(remota);
          setReady(true);
          return;
        } catch (error) {
          if (!vivo) return;
          setAviso(
            error instanceof Error
              ? `Supabase no respondió (${error.message}). Se usa la configuración local.`
              : "Supabase no respondió. Se usa la configuración local.",
          );
        }
      }

      const local = leerEmpresa() ?? EMPRESA_INICIAL;
      if (!leerEmpresa()) guardarEmpresa(local);
      if (!vivo) return;
      modeRef.current = "fallback";
      empresaRef.current = local;
      setMode("fallback");
      setEmpresa(local);
      setReady(true);
    }

    void cargar();
    return () => {
      vivo = false;
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    aplicarMarca(empresa.color_primario);
    actualizarFavicon(empresa.logo_url);
  }, [empresa, ready]);

  async function updateEmpresa(patch: Partial<EmpresaConfig>) {
    const next: EmpresaConfig = {
      ...empresaRef.current,
      ...patch,
      updated_at: new Date().toISOString(),
    };
    if (modeRef.current === "supabase") await guardarEmpresaRemota(next);
    else guardarEmpresa(next);
    empresaRef.current = next;
    setEmpresa(next);
  }

  async function uploadLogo(archivo: File) {
    const dataUrl = await archivoADataUrl(archivo, 512);
    if (modeRef.current === "supabase") {
      const url = await subirLogo(empresaRef.current.id, dataUrl);
      await updateEmpresa({ logo_url: url });
      return;
    }
    await updateEmpresa({ logo_url: dataUrl });
  }

  return (
    <EmpresaContext.Provider value={{ empresa, ready, mode, aviso, updateEmpresa, uploadLogo }}>
      {ready ? <title>{`${empresa.nombre_comercial} · Control de asistencia`}</title> : null}
      {children}
    </EmpresaContext.Provider>
  );
}

export function useEmpresa(): EmpresaContexto {
  const contexto = useContext(EmpresaContext);
  if (!contexto) throw new Error("useEmpresa debe usarse dentro de EmpresaProvider");
  return contexto;
}
