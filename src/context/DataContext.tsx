"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import type { AjusteNominaSemanal, DiaFestivo, Incidencia, Obra, RegistroChecada, Trabajador } from "@/types/database";
import { guardarDatos, leerDatos } from "@/lib/data/persist";
import {
  cargarDatosKiosco,
  cargarDatosRemotos,
  eliminarFestivoRemoto,
  eliminarObraRemota,
  guardarAjusteRemoto,
  guardarFestivoRemoto,
  guardarIncidenciaRemota,
  guardarObraRemota,
  guardarTrabajadorRemoto,
  insertarChecadaRemota,
  insertarFestivosRemotos,
  subirEvidencia,
  subirFotoRostro,
} from "@/lib/data/remote";
import { crearDatosSemilla } from "@/lib/data/seed";
import type { DatosOperacion } from "@/lib/data/types";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import type { ModoDatos } from "./EmpresaContext";

interface DatosContexto {
  ready: boolean;
  mode: ModoDatos;
  aviso: string | null;
  obras: Obra[];
  horarios: DatosOperacion["horarios"];
  trabajadores: Trabajador[];
  festivos: DiaFestivo[];
  registros: RegistroChecada[];
  incidencias: Incidencia[];
  ajustes: AjusteNominaSemanal[];
  guardarObra: (obra: Obra) => Promise<void>;
  eliminarObra: (id: string) => Promise<void>;
  guardarTrabajador: (trabajador: Trabajador) => Promise<Trabajador>;
  guardarFestivo: (festivo: DiaFestivo) => Promise<void>;
  eliminarFestivo: (id: string) => Promise<void>;
  importarFestivos: (festivos: DiaFestivo[]) => Promise<number>;
  guardarIncidencia: (incidencia: Incidencia) => Promise<void>;
  guardarAjuste: (ajuste: AjusteNominaSemanal) => Promise<void>;
  registrarChecada: (registro: RegistroChecada) => Promise<void>;
  incorporarChecada: (registro: RegistroChecada) => void;
}

const DataContext = createContext<DatosContexto | null>(null);

function fusionarPorId<T extends { id: string }>(lista: T[], item: T): T[] {
  return lista.some((actual) => actual.id === item.id)
    ? lista.map((actual) => (actual.id === item.id ? item : actual))
    : [...lista, item];
}

function fusionarIncidencia(lista: Incidencia[], incidencia: Incidencia): Incidencia[] {
  const indice = lista.findIndex(
    (item) =>
      item.id === incidencia.id ||
      (item.trabajador_id === incidencia.trabajador_id &&
        item.fecha === incidencia.fecha &&
        item.tipo === incidencia.tipo),
  );
  if (indice < 0) return [...lista, incidencia];
  return lista.map((item, posicion) => (posicion === indice ? incidencia : item));
}

export function DataProvider({ children }: { children: ReactNode }) {
  const [datos, setDatos] = useState<DatosOperacion | null>(null);
  const [ready, setReady] = useState(false);
  const [mode, setMode] = useState<ModoDatos>("fallback");
  const [aviso, setAviso] = useState<string | null>(null);
  const datosRef = useRef<DatosOperacion | null>(null);
  const modeRef = useRef<ModoDatos>("fallback");
  const esKiosco = usePathname().startsWith("/kiosco");

  useEffect(() => {
    let vivo = true;

    async function cargar() {
      if (isSupabaseConfigured()) {
        try {
          const remotos = esKiosco ? await cargarDatosKiosco() : await cargarDatosRemotos();
          if (!vivo) return;
          modeRef.current = "supabase";
          datosRef.current = remotos;
          setMode("supabase");
          setDatos(remotos);
          setReady(true);
          return;
        } catch (error) {
          if (!vivo) return;
          setAviso(
            error instanceof Error
              ? `No se pudieron leer los datos de Supabase (${error.message}). Se usa el modo local.`
              : "No se pudieron leer los datos de Supabase. Se usa el modo local.",
          );
        }
      }

      const locales = leerDatos() ?? crearDatosSemilla();
      if (!leerDatos()) guardarDatos(locales);
      if (!vivo) return;
      const visibles = esKiosco
        ? { ...locales, trabajadores: locales.trabajadores.map((trabajador) => ({ ...trabajador, salario_diario: 0 })) }
        : locales;
      modeRef.current = "fallback";
      datosRef.current = visibles;
      setMode("fallback");
      setDatos(visibles);
      setReady(true);
    }

    void cargar();
    return () => {
      vivo = false;
    };
  }, [esKiosco]);

  function aplicar(siguiente: DatosOperacion) {
    datosRef.current = siguiente;
    setDatos(siguiente);
    if (modeRef.current !== "fallback") return;
    if (!esKiosco) {
      guardarDatos(siguiente);
      return;
    }
    const guardados = leerDatos();
    if (!guardados) return;
    guardarDatos({ ...guardados, registros: siguiente.registros });
  }

  async function mutar(remoto: () => Promise<void>, producir: (actual: DatosOperacion) => DatosOperacion) {
    const actual = datosRef.current;
    if (!actual) return;
    setAviso(null);
    try {
      if (modeRef.current === "supabase") await remoto();
      aplicar(producir(actual));
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : "No se pudo guardar";
      setAviso(mensaje);
      throw error;
    }
  }

  async function guardarObra(obra: Obra) {
    const actual = datosRef.current;
    if (actual?.obras.some((item) => item.codigo_obra === obra.codigo_obra && item.id !== obra.id)) {
      throw new Error("Ya existe una obra con ese código");
    }
    await mutar(
      () => guardarObraRemota(obra),
      (datosActuales) => ({
        ...datosActuales,
        obras: fusionarPorId(datosActuales.obras, obra).sort((a, b) =>
          a.nombre.localeCompare(b.nombre, "es"),
        ),
      }),
    );
  }

  async function eliminarObra(id: string) {
    const actual = datosRef.current;
    if (actual?.trabajadores.some((trabajador) => trabajador.obra_id === id)) {
      throw new Error("Esta obra tiene trabajadores. Reasígnalos o desactívala.");
    }
    await mutar(
      () => eliminarObraRemota(id),
      (datosActuales) => ({
        ...datosActuales,
        obras: datosActuales.obras.filter((obra) => obra.id !== id),
      }),
    );
  }

  async function guardarTrabajador(trabajador: Trabajador): Promise<Trabajador> {
    const actual = datosRef.current;
    if (!actual) throw new Error("Los datos todavía no están listos");
    if (
      actual.trabajadores.some(
        (item) => item.numero_empleado === trabajador.numero_empleado && item.id !== trabajador.id,
      )
    ) {
      throw new Error("Ya existe un trabajador con ese número de empleado");
    }
    let final = trabajador;
    if (modeRef.current === "supabase" && trabajador.foto_url?.startsWith("data:")) {
      try {
        const url = await subirFotoRostro(trabajador.id, trabajador.foto_url);
        final = { ...trabajador, foto_url: url };
      } catch (error) {
        const mensaje = error instanceof Error ? error.message : "error de almacenamiento";
        throw new Error(`No se pudo subir la foto del rostro (${mensaje})`);
      }
    }
    await mutar(
      () => guardarTrabajadorRemoto(final),
      (datosActuales) => ({
        ...datosActuales,
        trabajadores: fusionarPorId(datosActuales.trabajadores, final).sort((a, b) =>
          a.numero_empleado.localeCompare(b.numero_empleado, "es", { numeric: true }),
        ),
      }),
    );
    return final;
  }

  async function guardarFestivo(festivo: DiaFestivo) {
    const actual = datosRef.current;
    if (actual?.festivos.some((item) => item.fecha === festivo.fecha && item.id !== festivo.id)) {
      throw new Error("Esa fecha ya está en el calendario");
    }
    await mutar(
      () => guardarFestivoRemoto(festivo),
      (datosActuales) => ({
        ...datosActuales,
        festivos: fusionarPorId(datosActuales.festivos, festivo).sort((a, b) =>
          a.fecha.localeCompare(b.fecha),
        ),
      }),
    );
  }

  async function eliminarFestivo(id: string) {
    await mutar(
      () => eliminarFestivoRemoto(id),
      (datosActuales) => ({
        ...datosActuales,
        festivos: datosActuales.festivos.filter((festivo) => festivo.id !== id),
      }),
    );
  }

  async function importarFestivos(nuevos: DiaFestivo[]) {
    const actual = datosRef.current;
    if (!actual) return 0;
    const fechas = new Set(actual.festivos.map((festivo) => festivo.fecha));
    const faltantes = nuevos.filter((festivo) => !fechas.has(festivo.fecha));
    if (faltantes.length === 0) return 0;
    await mutar(
      () => insertarFestivosRemotos(faltantes),
      (datosActuales) => {
        const existentes = new Set(datosActuales.festivos.map((festivo) => festivo.fecha));
        const extra = faltantes.filter((festivo) => !existentes.has(festivo.fecha));
        return {
          ...datosActuales,
          festivos: [...datosActuales.festivos, ...extra].sort((a, b) => a.fecha.localeCompare(b.fecha)),
        };
      },
    );
    return faltantes.length;
  }

  async function guardarAjuste(ajuste: AjusteNominaSemanal) {
    await mutar(
      () => guardarAjusteRemoto(ajuste),
      (datosActuales) => ({
        ...datosActuales,
        ajustes: fusionarPorId(datosActuales.ajustes ?? [], ajuste),
      }),
    );
  }

  async function guardarIncidencia(incidencia: Incidencia) {
    await mutar(
      () => guardarIncidenciaRemota(incidencia),
      (datosActuales) => ({
        ...datosActuales,
        incidencias: fusionarIncidencia(datosActuales.incidencias, incidencia),
      }),
    );
  }

  function incorporarChecada(registro: RegistroChecada) {
    const actual = datosRef.current;
    if (!actual || modeRef.current !== "supabase") return;
    if (actual.registros.some((item) => item.id === registro.id)) return;
    aplicar({ ...actual, registros: [...actual.registros, registro] });
  }

  async function registrarChecada(registro: RegistroChecada) {
    const actual = datosRef.current;
    if (!actual) return;
    setAviso(null);
    let final = registro;
    try {
      if (modeRef.current === "supabase") {
        if (registro.foto_evidencia_url?.startsWith("data:")) {
          try {
            const ruta = await subirEvidencia(registro.id, registro.foto_evidencia_url);
            final = { ...registro, foto_evidencia_url: ruta };
          } catch {
            final = { ...registro, foto_evidencia_url: null };
          }
        }
        await insertarChecadaRemota(final);
      }
      aplicar({ ...actual, registros: [...actual.registros, final] });
    } catch (error) {
      const mensaje = error instanceof Error ? error.message : "No se pudo registrar la checada";
      setAviso(mensaje);
      throw error;
    }
  }

  const valor: DatosContexto = {
    ready,
    mode,
    aviso,
    obras: datos?.obras ?? [],
    horarios: datos?.horarios ?? [],
    trabajadores: datos?.trabajadores ?? [],
    festivos: datos?.festivos ?? [],
    registros: datos?.registros ?? [],
    incidencias: datos?.incidencias ?? [],
    ajustes: datos?.ajustes ?? [],
    guardarObra,
    eliminarObra,
    guardarTrabajador,
    guardarFestivo,
    eliminarFestivo,
    importarFestivos,
    guardarIncidencia,
    guardarAjuste,
    registrarChecada,
    incorporarChecada,
  };

  return <DataContext.Provider value={valor}>{children}</DataContext.Provider>;
}

export function useDatos(): DatosContexto {
  const contexto = useContext(DataContext);
  if (!contexto) throw new Error("useDatos debe usarse dentro de DataProvider");
  return contexto;
}
