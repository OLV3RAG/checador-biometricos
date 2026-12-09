import type {
  DiaFestivo,
  Horario,
  AjusteNominaSemanal,
  Incidencia,
  Obra,
  RegistroChecada,
  Trabajador,
} from "@/types/database";

export interface DatosOperacion {
  obras: Obra[];
  horarios: Horario[];
  trabajadores: Trabajador[];
  festivos: DiaFestivo[];
  registros: RegistroChecada[];
  incidencias: Incidencia[];
  ajustes: AjusteNominaSemanal[];
}

export const PUESTOS = [
  "Albañil",
  "Fierrero",
  "Carpintero",
  "Residente",
  "Velador",
  "Oficial",
  "Ayudante general",
  "Cabo",
  "Herrero",
  "Electricista",
] as const;
