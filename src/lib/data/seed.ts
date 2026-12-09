import type { EmpresaConfig, Incidencia, Obra, RegistroChecada, Trabajador } from "@/types/database";
import { PIN_KIOSCO_INICIAL } from "@/lib/pin-kiosco";
import { fechaMX, lunesDe, minutosDesdeMedianoche, sumarDias } from "../dates";
import { festivosOficialesMexico } from "../festivos-mx";
import { HORARIOS_BASE } from "./horarios-base";
import type { DatosOperacion } from "./types";

export const EMPRESA_INICIAL: EmpresaConfig = {
  id: "11111111-1111-4111-8111-111111111111",
  nombre_comercial: "Mi Constructora",
  razon_social: "Mi Constructora S.A. de C.V.",
  rfc: "XAXX010101000",
  logo_url: null,
  color_primario: "#0F3D6E",
  tolerancia_minutos: 15,
  retardos_por_falta: 3,
  pago_septimo_dia: true,
  pin_kiosco: PIN_KIOSCO_INICIAL,
  requerir_prueba_vida: true,
  factor_hora_extra_doble: 2,
  factor_hora_extra_triple: 3,
  updated_at: "2026-01-01T06:00:00.000Z",
};

function iso(fecha: string, hora: string): string {
  return new Date(`${fecha}T${hora}:00-06:00`).toISOString();
}

function checada(
  trabajador: Trabajador,
  obra: Obra,
  fecha: string,
  hora: string,
  tipo: "ENTRADA" | "SALIDA",
): RegistroChecada {
  return {
    id: crypto.randomUUID(),
    trabajador_id: trabajador.id,
    obra_id: trabajador.obra_id,
    tipo,
    fecha_hora: iso(fecha, hora),
    latitud: obra.latitud,
    longitud: obra.longitud,
    dentro_geocerca: true,
    foto_evidencia_url: null,
    origen: "KIOSCO",
    synced: true,
  };
}

export function crearDatosSemilla(ahora = new Date()): DatosOperacion {
  const jornada = HORARIOS_BASE[0];
  const velada = HORARIOS_BASE[1];
  if (!jornada || !velada) {
    return {
      obras: [],
      horarios: HORARIOS_BASE,
      trabajadores: [],
      festivos: [],
      registros: [],
      incidencias: [],
      ajustes: [],
    };
  }

  const hoy = fechaMX(ahora);
  const creado = new Date(ahora.getTime() - 86_400_000 * 20).toISOString();
  const obras: Obra[] = [
    {
      id: crypto.randomUUID(),
      nombre: "Residencial Los Encinos",
      codigo_obra: "RES-ENC",
      direccion: "Av. de las Torres 120, Naucalpan",
      latitud: 19.4782,
      longitud: -99.2396,
      radio_metros: 150,
      activa: true,
      created_at: creado,
    },
    {
      id: crypto.randomUUID(),
      nombre: "Nave Industrial Norte",
      codigo_obra: "NAV-NOR",
      direccion: "Parque Industrial Tultitlán, Lote 8",
      latitud: 19.6451,
      longitud: -99.1698,
      radio_metros: 200,
      activa: true,
      created_at: creado,
    },
  ];
  const [encinos, nave] = obras;
  if (!encinos || !nave) {
    return {
      obras,
      horarios: HORARIOS_BASE,
      trabajadores: [],
      festivos: [],
      registros: [],
      incidencias: [],
      ajustes: [],
    };
  }

  const plantilla: Array<
    Omit<Trabajador, "id" | "created_at" | "foto_url" | "descriptor_facial" | "activo" | "infonavit_semanal" | "prestamo_semanal">
  > = [
    { numero_empleado: "1001", nombre_completo: "Juan Carlos Mendoza", puesto: "Albañil", salario_diario: 580, obra_id: encinos.id, horario_id: jornada.id },
    { numero_empleado: "1002", nombre_completo: "Luis Alberto Ramírez", puesto: "Fierrero", salario_diario: 650, obra_id: encinos.id, horario_id: jornada.id },
    { numero_empleado: "1003", nombre_completo: "Pedro Ignacio Solís", puesto: "Carpintero", salario_diario: 640, obra_id: encinos.id, horario_id: jornada.id },
    { numero_empleado: "1004", nombre_completo: "María Elena Cruz", puesto: "Residente", salario_diario: 1100, obra_id: encinos.id, horario_id: jornada.id },
    { numero_empleado: "1005", nombre_completo: "José Antonio Vidal", puesto: "Velador", salario_diario: 500, obra_id: encinos.id, horario_id: velada.id },
    { numero_empleado: "1006", nombre_completo: "Roberto Sánchez Díaz", puesto: "Albañil", salario_diario: 560, obra_id: nave.id, horario_id: jornada.id },
    { numero_empleado: "1007", nombre_completo: "Andrés Guzmán Peña", puesto: "Oficial", salario_diario: 760, obra_id: nave.id, horario_id: jornada.id },
    { numero_empleado: "1008", nombre_completo: "Carmen Ortiz Luna", puesto: "Ayudante general", salario_diario: 450, obra_id: nave.id, horario_id: jornada.id },
  ];

  const trabajadores: Trabajador[] = plantilla.map((item) => ({
    ...item,
    id: crypto.randomUUID(),
    descriptor_facial: null,
    foto_url: null,
    activo: true,
    infonavit_semanal: 0,
    prestamo_semanal: 0,
    created_at: creado,
  }));

  const lunes = lunesDe(hoy);
  const fechas = Array.from({ length: 6 }, (_, indice) => sumarDias(lunes, indice)).filter(
    (fecha) => fecha <= hoy,
  );
  const minutos = minutosDesdeMedianoche(ahora.toISOString());
  const registros: RegistroChecada[] = [];
  const incidencias: Incidencia[] = [];

  const ausenteHoy = trabajadores.find((item) => item.numero_empleado === "1003");
  if (ausenteHoy) {
    incidencias.push({
      id: crypto.randomUUID(),
      trabajador_id: ausenteHoy.id,
      fecha: hoy,
      tipo: "FALTA",
      justificada: false,
      notas: "No se presentó al frente.",
      created_at: ahora.toISOString(),
    });
  }

  const permiso = trabajadores.find((item) => item.numero_empleado === "1006");
  if (permiso && lunes < hoy) {
    incidencias.push({
      id: crypto.randomUUID(),
      trabajador_id: permiso.id,
      fecha: lunes,
      tipo: "PERMISO_GOCE",
      justificada: true,
      notas: "Permiso con goce de sueldo.",
      created_at: ahora.toISOString(),
    });
  }

  for (const fecha of fechas) {
    for (const trabajador of trabajadores) {
      if (trabajador.numero_empleado === "1003" && fecha === hoy) continue;
      if (trabajador.numero_empleado === "1006" && fecha === lunes && lunes < hoy) continue;
      const obra = obras.find((item) => item.id === trabajador.obra_id) ?? encinos;
      const esVelador = trabajador.horario_id === velada.id;
      if (esVelador && fecha === hoy && minutos < 19 * 60) continue;
      const tarde = trabajador.numero_empleado === "1002" || trabajador.numero_empleado === "1008";
      const horaEntrada = esVelador ? "18:52" : tarde ? "08:27" : "07:48";
      registros.push(checada(trabajador, obra, fecha, horaEntrada, "ENTRADA"));
      if (fecha < hoy && !esVelador) registros.push(checada(trabajador, obra, fecha, "17:06", "SALIDA"));
    }
  }

  const anio = Number(hoy.slice(0, 4));
  const festivos = festivosOficialesMexico(anio).map((festivo) => ({
    ...festivo,
    id: crypto.randomUUID(),
  }));

  return {
    obras,
    horarios: HORARIOS_BASE,
    trabajadores,
    festivos,
    registros,
    incidencias,
    ajustes: [],
  };
}
