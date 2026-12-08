"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { ModoDatos } from "@/context/EmpresaContext";
import { dataUrlABlob } from "@/lib/imagen";
import { insertarChecadaRemota, subirBlobEvidencia } from "@/lib/data/remote";
import {
  AVISO_SIN_RED,
  contarPendientes,
  drenarCola,
  eliminarPendiente,
  encolarChecada,
  esChecadaDuplicada,
  guardarCatalogo,
  leerCatalogo,
  listarPendientes,
  pendienteARegistro,
  type CatalogoKiosco,
  type ChecadaPendiente,
} from "@/lib/offline-queue";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import type { Obra, RegistroChecada, Trabajador } from "@/types/database";

export function useColaKiosco(opciones: {
  listo: boolean;
  mode: ModoDatos;
  obras: Obra[];
  trabajadores: Trabajador[];
  incorporarChecada: (registro: RegistroChecada) => void;
}): {
  enLinea: boolean;
  pendientes: number;
  avisoCola: string | null;
  catalogo: CatalogoKiosco | null;
  locales: RegistroChecada[];
  guardarSinRed: (registro: RegistroChecada, foto: string | null) => Promise<void>;
} {
  const { listo, mode, obras, trabajadores, incorporarChecada } = opciones;
  const [enLinea, setEnLinea] = useState(true);
  const [pendientes, setPendientes] = useState(0);
  const [avisoCola, setAvisoCola] = useState<string | null>(null);
  const [catalogo, setCatalogo] = useState<CatalogoKiosco | null>(null);
  const [locales, setLocales] = useState<RegistroChecada[]>([]);
  const incorporarRef = useRef(incorporarChecada);
  const modeRef = useRef(mode);
  const sincronizarRef = useRef<() => Promise<void>>(async () => undefined);
  const ocupado = useRef(false);

  useEffect(() => {
    incorporarRef.current = incorporarChecada;
    modeRef.current = mode;
  }, [incorporarChecada, mode]);

  const refrescar = useCallback(async () => {
    const [cantidad, lista] = await Promise.all([contarPendientes(), listarPendientes()]);
    setPendientes(cantidad);
    setLocales(lista.map(pendienteARegistro));
    if (cantidad === 0) setAvisoCola(null);
  }, []);

  const sincronizar = useCallback(async () => {
    if (!isSupabaseConfigured() || !navigator.onLine || ocupado.current) return;
    ocupado.current = true;
    try {
      let subidas = 0;
      do {
        subidas = await drenarCola(
          listarPendientes,
          async (item) => {
            let fotoUrl: string | null = null;
            if (item.foto && item.foto.size > 0) {
              fotoUrl = await subirBlobEvidencia(item.id, item.foto);
            }
            const registro: RegistroChecada = {
              ...pendienteARegistro(item),
              foto_evidencia_url: fotoUrl,
              synced: true,
            };
            try {
              await insertarChecadaRemota(registro);
            } catch (error) {
              if (!esChecadaDuplicada(error)) throw error;
            }
            if (modeRef.current === "supabase") incorporarRef.current(registro);
          },
          eliminarPendiente,
          () => navigator.onLine,
        );
      } while (subidas > 0 && navigator.onLine);
    } finally {
      ocupado.current = false;
      await refrescar();
    }
  }, [refrescar]);

  useEffect(() => {
    sincronizarRef.current = sincronizar;
  }, [sincronizar]);

  useEffect(() => {
    const actualizar = () => {
      const linea = navigator.onLine;
      setEnLinea(linea);
      if (linea) void sincronizarRef.current();
    };
    window.addEventListener("online", actualizar);
    window.addEventListener("offline", actualizar);

    async function preparar() {
      try {
        const guardado = await leerCatalogo();
        setCatalogo(guardado);
        setEnLinea(navigator.onLine);
        await refrescar();
        if (navigator.onLine) await sincronizarRef.current();
      } catch {
        setEnLinea(typeof navigator === "undefined" ? true : navigator.onLine);
      }
    }

    void preparar();
    return () => {
      window.removeEventListener("online", actualizar);
      window.removeEventListener("offline", actualizar);
    };
  }, [refrescar]);

  useEffect(() => {
    if (!listo || !enLinea) return;
    if (mode !== "supabase" && isSupabaseConfigured()) return;
    const copia: CatalogoKiosco = {
      obras: obras.filter((obra) => obra.activa),
      trabajadores: trabajadores
        .filter((trabajador) => trabajador.activo)
        .map((trabajador) => ({
          ...trabajador,
          foto_url: trabajador.foto_url?.startsWith("data:") ? null : trabajador.foto_url,
        })),
      guardadoEn: new Date().toISOString(),
    };
    void guardarCatalogo(copia)
      .then(() => setCatalogo(copia))
      .catch(() => undefined);
  }, [enLinea, listo, mode, obras, trabajadores]);

  async function guardarSinRed(registro: RegistroChecada, foto: string | null) {
    const item: ChecadaPendiente = {
      id: registro.id,
      trabajador_id: registro.trabajador_id,
      obra_id: registro.obra_id,
      tipo: registro.tipo,
      fecha_hora: registro.fecha_hora,
      latitud: registro.latitud,
      longitud: registro.longitud,
      dentro_geocerca: registro.dentro_geocerca,
      origen: "KIOSCO",
      foto: foto?.startsWith("data:") ? dataUrlABlob(foto) : null,
    };
    await encolarChecada(item);
    setAvisoCola(AVISO_SIN_RED);
    await refrescar();
  }

  return { enLinea, pendientes, avisoCola, catalogo, locales, guardarSinRed };
}
