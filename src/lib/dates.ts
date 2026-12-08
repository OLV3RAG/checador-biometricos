export const ZONA = "America/Mexico_City";

const DIAS_CORTOS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"] as const;

const SEMANA: Record<string, number> = {
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
  Sun: 7,
};

export function fechaMX(fecha: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: ZONA,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(fecha);
}

export function anclaMexico(fechaIso: string): Date {
  return new Date(`${fechaIso.slice(0, 10)}T18:00:00.000Z`);
}

export function sumarDias(fechaIso: string, dias: number): string {
  const fecha = anclaMexico(fechaIso);
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return fechaMX(fecha);
}

export function diaIso(fechaIso: string): number {
  const nombre = new Intl.DateTimeFormat("en-US", {
    timeZone: ZONA,
    weekday: "short",
  }).format(anclaMexico(fechaIso));
  return SEMANA[nombre] ?? 1;
}

export function lunesDe(fechaIso: string): string {
  return sumarDias(fechaIso, -(diaIso(fechaIso) - 1));
}

export function diasLaboralesDeSemana(lunesIso: string): string[] {
  return Array.from({ length: 6 }, (_, indice) => sumarDias(lunesIso, indice));
}

export function minutosDeHora(hora: string): number {
  const [horas, minutos] = hora.split(":");
  const h = Number(horas);
  const m = Number(minutos);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function minutosDesdeMedianoche(iso: string): number {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return 0;
  const partes = new Intl.DateTimeFormat("en-GB", {
    timeZone: ZONA,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(fecha);
  const hora = Number(partes.find((parte) => parte.type === "hour")?.value ?? "0");
  const minuto = Number(partes.find((parte) => parte.type === "minute")?.value ?? "0");
  return hora * 60 + minuto;
}

export function fechaDeInstante(iso: string): string | null {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return null;
  return fechaMX(fecha);
}

export function etiquetaDia(indice: number): string {
  return DIAS_CORTOS[indice] ?? "";
}

export function formatoFechaCorta(fechaIso: string): string {
  return new Intl.DateTimeFormat("es-MX", {
    timeZone: ZONA,
    day: "numeric",
    month: "short",
  }).format(anclaMexico(fechaIso));
}

export function formatoFechaLarga(fecha: Date): string {
  return new Intl.DateTimeFormat("es-MX", {
    timeZone: ZONA,
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(fecha);
}

export function formatoReloj(fecha: Date): string {
  return new Intl.DateTimeFormat("es-MX", {
    timeZone: ZONA,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).format(fecha);
}

export function formatoHora(iso: string): string {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return "";
  return new Intl.DateTimeFormat("es-MX", {
    timeZone: ZONA,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(fecha);
}

export function horaVisible(hora: string): string {
  return hora.slice(0, 5);
}
