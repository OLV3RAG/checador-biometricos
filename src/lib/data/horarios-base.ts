import type { Horario } from "@/types/database";

export const HORARIOS_BASE: Horario[] = [
  {
    id: "22222222-2222-4222-8222-222222222221",
    nombre: "Jornada de obra",
    hora_entrada: "08:00:00",
    hora_salida: "17:00:00",
    dias_laborales: [1, 2, 3, 4, 5, 6],
  },
  {
    id: "22222222-2222-4222-8222-222222222222",
    nombre: "Velada",
    hora_entrada: "19:00:00",
    hora_salida: "07:00:00",
    dias_laborales: [1, 2, 3, 4, 5, 6],
  },
];
