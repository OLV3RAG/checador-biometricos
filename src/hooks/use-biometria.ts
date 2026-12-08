"use client";

import { useEffect, useRef, useState } from "react";
import {
  cargarMotor,
  dibujarCaja,
  INTERVALO_ROSTRO_MS,
  leerRostro,
  type RostroLeido,
} from "@/lib/biometria";

export function useMotorBiometrico(activo: boolean): {
  estado: "ocioso" | "cargando" | "listo" | "error";
  detalle: string | null;
  reintentar: () => void;
} {
  const [fase, setFase] = useState<"pendiente" | "listo" | "error">("pendiente");
  const [detalle, setDetalle] = useState<string | null>(null);
  const [intento, setIntento] = useState(0);
  const estado = !activo ? "ocioso" : fase === "pendiente" ? "cargando" : fase;

  useEffect(() => {
    if (!activo) return;
    let vivo = true;

    async function cargar() {
      try {
        await cargarMotor();
        if (vivo) setFase("listo");
      } catch (error) {
        if (!vivo) return;
        setDetalle(error instanceof Error ? error.message : "No se pudo cargar el motor biométrico");
        setFase("error");
      }
    }

    void cargar();
    return () => {
      vivo = false;
    };
  }, [activo, intento]);

  return {
    estado,
    detalle,
    reintentar: () => {
      setDetalle(null);
      setFase("pendiente");
      setIntento((valor) => valor + 1);
    },
  };
}

export function useSeguimientoRostro(
  activo: boolean,
  obtenerVideo: () => HTMLVideoElement | null,
  obtenerLienzo: () => HTMLCanvasElement | null,
  alVer: (rostro: RostroLeido | null) => void,
  intervaloMs = INTERVALO_ROSTRO_MS,
): void {
  const alVerRef = useRef(alVer);
  const videoRef = useRef(obtenerVideo);
  const lienzoRef = useRef(obtenerLienzo);
  const intervaloRef = useRef(intervaloMs);

  useEffect(() => {
    alVerRef.current = alVer;
    videoRef.current = obtenerVideo;
    lienzoRef.current = obtenerLienzo;
    intervaloRef.current = intervaloMs;
  }, [alVer, intervaloMs, obtenerLienzo, obtenerVideo]);

  useEffect(() => {
    if (!activo) return;
    let vivo = true;

    async function ciclo() {
      while (vivo) {
        const inicio = performance.now();
        const video = videoRef.current();
        let rostro: RostroLeido | null = null;
        if (video) {
          try {
            rostro = await leerRostro(video);
          } catch {
            rostro = null;
          }
        }
        if (!vivo) return;
        const lienzo = lienzoRef.current();
        if (lienzo && video) dibujarCaja(lienzo, video, rostro?.caja ?? null);
        alVerRef.current(rostro);
        const espera = intervaloRef.current - (performance.now() - inicio);
        if (espera > 0) {
          await new Promise((resolver) => {
            window.setTimeout(resolver, espera);
          });
        }
      }
    }

    void ciclo();
    return () => {
      vivo = false;
    };
  }, [activo]);
}
