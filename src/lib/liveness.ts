export interface PuntoPlano {
  x: number;
  y: number;
}

export const VIGENCIA_VIDA_MS = 8000;
const VENTANA_PARPADEO_MS = 1500;
const CAIDA_MINIMA = 0.07;
const EAR_CERRADO = 0.23;
const GIRO_MINIMO = 0.09;
const CONFIRMACIONES_GIRO = 2;

export interface EstadoVida {
  baseEar: number;
  baseYaw: number;
  muestras: number;
  caidaEn: number | null;
  girosSeguidos: number;
  superada: boolean;
  progreso: number;
}

function distancia(origen: PuntoPlano, destino: PuntoPlano): number {
  return Math.hypot(origen.x - destino.x, origen.y - destino.y);
}

function aspectoOjo(puntos: PuntoPlano[], inicio: number): number {
  const externo = puntos[inicio];
  const superiorA = puntos[inicio + 1];
  const superiorB = puntos[inicio + 2];
  const interno = puntos[inicio + 3];
  const inferiorB = puntos[inicio + 4];
  const inferiorA = puntos[inicio + 5];
  if (!externo || !superiorA || !superiorB || !interno || !inferiorB || !inferiorA) return 0;
  const ancho = distancia(externo, interno);
  if (ancho < 1e-4) return 0;
  return (distancia(superiorA, inferiorA) + distancia(superiorB, inferiorB)) / (2 * ancho);
}

export function relacionOjos(puntos: PuntoPlano[]): number {
  return (aspectoOjo(puntos, 36) + aspectoOjo(puntos, 42)) / 2;
}

export function giroCabeza(puntos: PuntoPlano[]): number {
  const ojoA = puntos[36];
  const ojoB = puntos[45];
  const nariz = puntos[30];
  if (!ojoA || !ojoB || !nariz) return 0;
  const ancho = distancia(ojoA, ojoB);
  if (ancho < 1e-4) return 0;
  return (nariz.x - (ojoA.x + ojoB.x) / 2) / ancho;
}

export function crearEstadoVida(): EstadoVida {
  return {
    baseEar: 0,
    baseYaw: 0,
    muestras: 0,
    caidaEn: null,
    girosSeguidos: 0,
    superada: false,
    progreso: 0,
  };
}

export function avanzarVida(estado: EstadoVida, puntos: PuntoPlano[], ahora: number): EstadoVida {
  if (estado.superada || puntos.length < 68) return estado;
  const ear = relacionOjos(puntos);
  const yaw = giroCabeza(puntos);
  if (!Number.isFinite(ear) || !Number.isFinite(yaw) || ear <= 0) return estado;

  const muestras = estado.muestras + 1;
  if (muestras <= 3) {
    return {
      ...estado,
      muestras,
      baseEar: estado.muestras === 0 ? ear : estado.baseEar * 0.5 + ear * 0.5,
      baseYaw: estado.muestras === 0 ? yaw : estado.baseYaw * 0.5 + yaw * 0.5,
      progreso: 0.15,
    };
  }

  const calibrando = estado.caidaEn === null;
  const baseEar = calibrando ? estado.baseEar * 0.85 + ear * 0.15 : estado.baseEar;
  const caida = ear < baseEar - CAIDA_MINIMA && ear < EAR_CERRADO;
  let caidaEn = estado.caidaEn;
  let superada = false;
  let progreso = 0.2;
  let girosSeguidos = 0;

  if (caida) {
    caidaEn = caidaEn ?? ahora;
    progreso = 0.55;
  } else if (caidaEn !== null) {
    const aTiempo = ahora - caidaEn <= VENTANA_PARPADEO_MS;
    if (aTiempo && ear > baseEar - 0.03) {
      superada = true;
      progreso = 1;
    } else if (!aTiempo) {
      caidaEn = null;
    } else {
      progreso = 0.55;
    }
  }

  const giro = Math.abs(yaw - estado.baseYaw);
  if (!superada && giro >= GIRO_MINIMO) {
    girosSeguidos = estado.girosSeguidos + 1;
    progreso = Math.max(progreso, Math.min(0.9, 0.35 + girosSeguidos * 0.25));
    if (girosSeguidos >= CONFIRMACIONES_GIRO) {
      superada = true;
      progreso = 1;
    }
  }

  return {
    baseEar,
    baseYaw: estado.baseYaw,
    muestras,
    caidaEn,
    girosSeguidos,
    superada,
    progreso,
  };
}
