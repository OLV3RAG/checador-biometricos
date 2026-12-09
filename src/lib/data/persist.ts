import type { EmpresaConfig } from "@/types/database";
import { pinKioscoDe } from "@/lib/pin-kiosco";
import type { DatosOperacion } from "./types";

const CLAVE_DATOS = "checador.datos.v1";
const CLAVE_EMPRESA = "checador.empresa.v1";

function almacen(): Storage | null {
  if (typeof window === "undefined") return null;
  return window.localStorage;
}

export function leerEmpresa(): EmpresaConfig | null {
  const raw = almacen()?.getItem(CLAVE_EMPRESA);
  if (!raw) return null;
  try {
    const empresa = JSON.parse(raw) as EmpresaConfig;
    if (!empresa || typeof empresa.nombre_comercial !== "string" || !empresa.id) return null;
    return {
      ...empresa,
      pin_kiosco: pinKioscoDe(empresa.pin_kiosco),
      requerir_prueba_vida: empresa.requerir_prueba_vida !== false,
      factor_hora_extra_doble: Number.isFinite(Number(empresa.factor_hora_extra_doble))
        ? Number(empresa.factor_hora_extra_doble)
        : 2,
      factor_hora_extra_triple: Number.isFinite(Number(empresa.factor_hora_extra_triple))
        ? Number(empresa.factor_hora_extra_triple)
        : 3,
    };
  } catch {
    return null;
  }
}

export function guardarEmpresa(empresa: EmpresaConfig): void {
  almacen()?.setItem(CLAVE_EMPRESA, JSON.stringify(empresa));
}

function esDatos(valor: unknown): valor is DatosOperacion {
  if (!valor || typeof valor !== "object") return false;
  const datos = valor as DatosOperacion;
  return Array.isArray(datos.obras) && Array.isArray(datos.trabajadores) && Array.isArray(datos.horarios);
}

export function leerDatos(): DatosOperacion | null {
  const raw = almacen()?.getItem(CLAVE_DATOS);
  if (!raw) return null;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!esDatos(parsed)) return null;
    return { ...parsed, ajustes: Array.isArray(parsed.ajustes) ? parsed.ajustes : [] };
  } catch {
    return null;
  }
}

export function guardarDatos(datos: DatosOperacion): void {
  const storage = almacen();
  if (!storage) return;
  const serializado = JSON.stringify(datos);
  try {
    storage.setItem(CLAVE_DATOS, serializado);
  } catch {
    const sinFotos: DatosOperacion = {
      ...datos,
      trabajadores: datos.trabajadores.map((trabajador) => ({ ...trabajador, foto_url: null })),
      registros: datos.registros.map((registro) => ({ ...registro, foto_evidencia_url: null })),
    };
    storage.setItem(CLAVE_DATOS, JSON.stringify(sinFotos));
  }
}
