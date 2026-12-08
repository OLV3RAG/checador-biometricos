import type * as FaceApi from "@vladmandic/face-api";

export const UMBRAL_ROSTRO = 0.5;
export const INTERVALO_ROSTRO_MS = 400;
const LONGITUD_DESCRIPTOR = 128;
const MODELOS = "/models";

export interface CajaRostro {
  x: number;
  y: number;
  ancho: number;
  alto: number;
}

export interface RostroLeido {
  descriptor: number[];
  caja: CajaRostro;
  puntos: Array<{ x: number; y: number }>;
}

export interface CandidatoRostro {
  id: string;
  descriptor: number[];
}

export interface CoincidenciaRostro {
  id: string;
  distancia: number;
}

type ModuloFacial = typeof FaceApi;

let carga: Promise<ModuloFacial> | null = null;

export function cargarMotor(): Promise<ModuloFacial> {
  if (!carga) {
    carga = prepararMotor().catch((error: unknown) => {
      carga = null;
      throw error;
    });
  }
  return carga;
}

async function prepararMotor(): Promise<ModuloFacial> {
  const faceapi = await import("@vladmandic/face-api/dist/face-api.esm.js");
  await Promise.all([
    faceapi.nets.tinyFaceDetector.loadFromUri(MODELOS),
    faceapi.nets.faceLandmark68Net.loadFromUri(MODELOS),
    faceapi.nets.faceRecognitionNet.loadFromUri(MODELOS),
  ]);
  return faceapi;
}

export function descriptorValido(descriptor: number[] | null | undefined): descriptor is number[] {
  return Array.isArray(descriptor) && descriptor.length === LONGITUD_DESCRIPTOR;
}

export function distanciaEuclidea(origen: number[], destino: number[]): number {
  const limite = Math.min(origen.length, destino.length);
  let suma = 0;
  for (let indice = 0; indice < limite; indice += 1) {
    const delta = (origen[indice] ?? 0) - (destino[indice] ?? 0);
    suma += delta * delta;
  }
  return Math.sqrt(suma);
}

export function identificarRostro(
  descriptor: number[],
  candidatos: CandidatoRostro[],
): CoincidenciaRostro | null {
  if (!descriptorValido(descriptor)) return null;
  let mejor: CoincidenciaRostro | null = null;
  for (const candidato of candidatos) {
    if (candidato.descriptor.length !== LONGITUD_DESCRIPTOR) continue;
    const distancia = distanciaEuclidea(descriptor, candidato.descriptor);
    if (!mejor || distancia < mejor.distancia) mejor = { id: candidato.id, distancia };
  }
  if (!mejor || mejor.distancia >= UMBRAL_ROSTRO) return null;
  return mejor;
}

export async function leerRostro(video: HTMLVideoElement): Promise<RostroLeido | null> {
  if (video.readyState < 2 || video.videoWidth === 0) return null;
  const faceapi = await cargarMotor();
  const opciones = new faceapi.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.5 });
  const resultado = await faceapi
    .detectSingleFace(video, opciones)
    .withFaceLandmarks()
    .withFaceDescriptor();
  if (!resultado || resultado.descriptor.length !== LONGITUD_DESCRIPTOR) return null;
  const posiciones = resultado.landmarks.positions;
  if (posiciones.length < 68) return null;
  const caja = resultado.detection.box;
  return {
    descriptor: Array.from(resultado.descriptor),
    caja: { x: caja.x, y: caja.y, ancho: caja.width, alto: caja.height },
    puntos: posiciones.slice(0, 68).map((punto) => ({ x: punto.x, y: punto.y })),
  };
}

export function dibujarCaja(
  lienzo: HTMLCanvasElement,
  video: HTMLVideoElement,
  caja: CajaRostro | null,
): void {
  const ancho = video.clientWidth;
  const alto = video.clientHeight;
  if (ancho === 0 || alto === 0) return;
  if (lienzo.width !== ancho) lienzo.width = ancho;
  if (lienzo.height !== alto) lienzo.height = alto;
  const contexto = lienzo.getContext("2d");
  if (!contexto) return;
  contexto.clearRect(0, 0, ancho, alto);
  if (!caja || video.videoWidth === 0 || video.videoHeight === 0) return;
  const escala = Math.max(ancho / video.videoWidth, alto / video.videoHeight);
  const x = caja.x * escala + (ancho - video.videoWidth * escala) / 2;
  const y = caja.y * escala + (alto - video.videoHeight * escala) / 2;
  contexto.strokeStyle = "#22c55e";
  contexto.lineWidth = 3;
  contexto.strokeRect(x, y, caja.ancho * escala, caja.alto * escala);
}
