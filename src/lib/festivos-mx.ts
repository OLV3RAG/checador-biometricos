import type { DiaFestivo } from "../types/database";
import { diaIso, fechaMX, sumarDias } from "./dates";

function enesimoLunes(anio: number, mes: number, enesimo: number): string {
  const inicio = `${anio}-${String(mes).padStart(2, "0")}-01`;
  const desplazamiento = (8 - diaIso(inicio)) % 7;
  const primerLunes = sumarDias(inicio, desplazamiento);
  return sumarDias(primerLunes, (enesimo - 1) * 7);
}

export function festivosOficialesMexico(anio: number): Array<Omit<DiaFestivo, "id">> {
  const festivos: Array<Omit<DiaFestivo, "id">> = [
    { fecha: `${anio}-01-01`, descripcion: "Año Nuevo", factor_pago: 3, aplica_descanso_pagado: true },
    {
      fecha: enesimoLunes(anio, 2, 1),
      descripcion: "Día de la Constitución",
      factor_pago: 3,
      aplica_descanso_pagado: true,
    },
    {
      fecha: enesimoLunes(anio, 3, 3),
      descripcion: "Natalicio de Benito Juárez",
      factor_pago: 3,
      aplica_descanso_pagado: true,
    },
    { fecha: `${anio}-05-01`, descripcion: "Día del Trabajo", factor_pago: 3, aplica_descanso_pagado: true },
    {
      fecha: `${anio}-09-16`,
      descripcion: "Día de la Independencia",
      factor_pago: 3,
      aplica_descanso_pagado: true,
    },
    {
      fecha: enesimoLunes(anio, 11, 3),
      descripcion: "Día de la Revolución Mexicana",
      factor_pago: 3,
      aplica_descanso_pagado: true,
    },
    { fecha: `${anio}-12-25`, descripcion: "Navidad", factor_pago: 3, aplica_descanso_pagado: true },
  ];

  if (anio >= 2024 && (anio - 2024) % 6 === 0) {
    festivos.push({
      fecha: `${anio}-10-01`,
      descripcion: "Transmisión del Poder Ejecutivo Federal",
      factor_pago: 3,
      aplica_descanso_pagado: true,
    });
  }

  return festivos.sort((a, b) => a.fecha.localeCompare(b.fecha));
}

export function anioDeFecha(fecha: Date): number {
  return Number(fechaMX(fecha).slice(0, 4));
}
