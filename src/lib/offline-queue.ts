import type { Obra, RegistroChecada, TipoChecada, Trabajador } from "@/types/database";

export const AVISO_SIN_RED = "Sin red: registro guardado en cola para sincronizar";

const BASE = "checador-kiosco";
const VERSION = 1;
const TIENDA_CATALOGO = "catalogo";
const TIENDA_PENDIENTES = "pendientes";
const CLAVE_CATALOGO = "actual";

export interface CatalogoKiosco {
  obras: Obra[];
  trabajadores: Trabajador[];
  guardadoEn: string;
}

export interface ChecadaPendiente {
  id: string;
  trabajador_id: string;
  obra_id: string;
  tipo: TipoChecada;
  fecha_hora: string;
  latitud: number | null;
  longitud: number | null;
  dentro_geocerca: boolean;
  origen: "KIOSCO";
  foto: Blob | null;
}

export function esFallaDeRed(
  error: unknown,
  enLinea = typeof navigator === "undefined" ? true : navigator.onLine,
): boolean {
  if (!enLinea) return true;
  if (error instanceof TypeError) return true;
  const mensaje = error instanceof Error ? error.message : "";
  return /failed to fetch|network|offline|load failed|timeout|conexi[oó]n/i.test(mensaje);
}

export function esChecadaDuplicada(error: unknown): boolean {
  const mensaje = error instanceof Error ? error.message : "";
  return /duplicate key|23505|already exists/i.test(mensaje);
}

export function pendienteARegistro(item: ChecadaPendiente): RegistroChecada {
  return {
    id: item.id,
    trabajador_id: item.trabajador_id,
    obra_id: item.obra_id,
    tipo: item.tipo,
    fecha_hora: item.fecha_hora,
    latitud: item.latitud,
    longitud: item.longitud,
    dentro_geocerca: item.dentro_geocerca,
    foto_evidencia_url: null,
    origen: item.origen,
    synced: false,
  };
}

export async function drenarCola(
  listar: () => Promise<ChecadaPendiente[]>,
  publicar: (item: ChecadaPendiente) => Promise<void>,
  eliminar: (id: string) => Promise<void>,
  sigueEnLinea: () => boolean,
): Promise<number> {
  const pendientes = await listar();
  let subidas = 0;
  for (const item of pendientes) {
    if (!sigueEnLinea()) break;
    await publicar(item);
    await eliminar(item.id);
    subidas += 1;
  }
  return subidas;
}

function pedir<T>(solicitud: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    solicitud.onsuccess = () => resolve(solicitud.result);
    solicitud.onerror = () => reject(solicitud.error ?? new Error("IndexedDB rechazó la operación"));
  });
}

function abrir(): Promise<IDBDatabase> {
  if (typeof indexedDB === "undefined") {
    return Promise.reject(new Error("Este navegador no tiene IndexedDB"));
  }
  return new Promise((resolve, reject) => {
    const solicitud = indexedDB.open(BASE, VERSION);
    solicitud.onupgradeneeded = () => {
      const base = solicitud.result;
      if (!base.objectStoreNames.contains(TIENDA_CATALOGO)) base.createObjectStore(TIENDA_CATALOGO);
      if (!base.objectStoreNames.contains(TIENDA_PENDIENTES)) {
        base.createObjectStore(TIENDA_PENDIENTES, { keyPath: "id" });
      }
    };
    solicitud.onsuccess = () => resolve(solicitud.result);
    solicitud.onerror = () => reject(solicitud.error ?? new Error("No se pudo abrir IndexedDB"));
  });
}

async function transaccion<T>(
  tienda: string,
  modo: IDBTransactionMode,
  correr: (almacen: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const base = await abrir();
  try {
    const tx = base.transaction(tienda, modo);
    const completada = new Promise<void>((resolve, reject) => {
      tx.oncomplete = () => resolve();
      tx.onabort = () => reject(tx.error ?? new Error("Transacción abortada"));
      tx.onerror = () => reject(tx.error ?? new Error("Transacción fallida"));
    });
    const resultado = await pedir(correr(tx.objectStore(tienda)));
    await completada;
    return resultado;
  } finally {
    base.close();
  }
}

export async function guardarCatalogo(catalogo: CatalogoKiosco): Promise<void> {
  await transaccion(TIENDA_CATALOGO, "readwrite", (almacen) => almacen.put(catalogo, CLAVE_CATALOGO));
}

export async function leerCatalogo(): Promise<CatalogoKiosco | null> {
  if (typeof indexedDB === "undefined") return null;
  const guardado = await transaccion<CatalogoKiosco | undefined>(TIENDA_CATALOGO, "readonly", (almacen) =>
    almacen.get(CLAVE_CATALOGO),
  );
  if (!guardado || !Array.isArray(guardado.obras) || !Array.isArray(guardado.trabajadores)) return null;
  return guardado;
}

export async function encolarChecada(item: ChecadaPendiente): Promise<void> {
  await transaccion(TIENDA_PENDIENTES, "readwrite", (almacen) => almacen.put(item));
}

export async function listarPendientes(): Promise<ChecadaPendiente[]> {
  if (typeof indexedDB === "undefined") return [];
  const lista = await transaccion<ChecadaPendiente[]>(TIENDA_PENDIENTES, "readonly", (almacen) => almacen.getAll());
  return lista.sort((a, b) => a.fecha_hora.localeCompare(b.fecha_hora));
}

export async function contarPendientes(): Promise<number> {
  if (typeof indexedDB === "undefined") return 0;
  return transaccion(TIENDA_PENDIENTES, "readonly", (almacen) => almacen.count());
}

export async function eliminarPendiente(id: string): Promise<void> {
  await transaccion(TIENDA_PENDIENTES, "readwrite", (almacen) => almacen.delete(id));
}
