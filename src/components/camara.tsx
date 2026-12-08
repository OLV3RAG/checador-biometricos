"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { capturarFotograma } from "@/lib/imagen";
import { cn } from "@/lib/ui";

export interface CamaraHandle {
  capturar: () => string | null;
  video: () => HTMLVideoElement | null;
  lienzo: () => HTMLCanvasElement | null;
}

export const Camara = forwardRef<
  CamaraHandle,
  { activa: boolean; className?: string; claseVideo?: string; espejo?: boolean }
>(function Camara({ activa, className, claseVideo, espejo = false }, ref) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const lienzoRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);

  useImperativeHandle(ref, () => ({
    capturar: () => capturarFotograma(videoRef.current, 720, espejo),
    video: () => videoRef.current,
    lienzo: () => lienzoRef.current,
  }));

  useEffect(() => {
    if (!activa) return;
    let cancelado = false;

    async function iniciar() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setError("Este navegador no permite usar la cámara.");
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 960 } },
          audio: false,
        });
        if (cancelado) {
          stream.getTracks().forEach((pista) => pista.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => undefined);
        }
        setError(null);
      } catch {
        setError("No se pudo abrir la cámara. Revisa el permiso del navegador.");
      }
    }

    void iniciar();
    return () => {
      cancelado = true;
      streamRef.current?.getTracks().forEach((pista) => pista.stop());
      streamRef.current = null;
    };
  }, [activa]);

  return (
    <div className={className}>
      <div
        className={cn(
          "relative overflow-hidden rounded-2xl border border-line bg-black",
          espejo && "-scale-x-100",
        )}
      >
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={cn("w-full object-cover", claseVideo ?? "aspect-[4/3]")}
        />
        <canvas ref={lienzoRef} className="pointer-events-none absolute inset-0 h-full w-full" />
      </div>
      {error ? <p className="mt-2 text-sm text-red-700 dark:text-red-200">{error}</p> : null}
    </div>
  );
});
