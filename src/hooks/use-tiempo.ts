"use client";

import { useEffect, useState } from "react";
import { fechaMX, lunesDe, sumarDias } from "@/lib/dates";

export function useAhora(intervaloMs = 30_000): Date | null {
  const [ahora, setAhora] = useState<Date | null>(null);

  useEffect(() => {
    const actualizar = () => setAhora(new Date());
    actualizar();
    const id = window.setInterval(actualizar, intervaloMs);
    return () => window.clearInterval(id);
  }, [intervaloMs]);

  return ahora;
}

export function useSemana() {
  const ahora = useAhora();
  const [desplazamiento, setDesplazamiento] = useState(0);
  const lunes = ahora ? sumarDias(lunesDe(fechaMX(ahora)), desplazamiento * 7) : null;

  function mover(semanas: number) {
    setDesplazamiento((actual) => actual + semanas);
  }

  return { ahora, lunes, mover };
}
