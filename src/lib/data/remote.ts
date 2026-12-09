import type {
  AjusteNominaSemanal,
  DiaFestivo,
  EmpresaConfig,
  Horario,
  Incidencia,
  Obra,
  RegistroChecada,
  Trabajador,
} from "@/types/database";
import { sumarDias, fechaMX } from "../dates";
import { dataUrlABlob } from "../imagen";
import { pinKioscoDe } from "@/lib/pin-kiosco";
import { getBrowserClient } from "../supabase/client";
import { HORARIOS_BASE } from "./horarios-base";
import { EMPRESA_INICIAL } from "./seed";
import type { DatosOperacion } from "./types";

function fallo(mensaje: string): never {
  throw new Error(mensaje);
}

function numero(valor: unknown, respaldo = 0): number {
  const convertido = typeof valor === "number" ? valor : Number(valor);
  return Number.isFinite(convertido) ? convertido : respaldo;
}

function hora(valor: string): string {
  const [h = "00", m = "00", s = "00"] = valor.split(":");
  return `${h.padStart(2, "0")}:${m.padStart(2, "0")}:${s.padStart(2, "0")}`;
}

function dias(valor: unknown): number[] {
  if (!Array.isArray(valor)) return [1, 2, 3, 4, 5, 6];
  const lista = valor.map(Number).filter((item) => item >= 1 && item <= 7);
  return lista.length > 0 ? lista : [1, 2, 3, 4, 5, 6];
}

function descriptor(valor: unknown): number[] | null {
  if (!Array.isArray(valor)) return null;
  const lista = valor.filter((item): item is number => typeof item === "number");
  return lista.length > 0 ? lista : null;
}

function mapEmpresa(row: EmpresaConfig): EmpresaConfig {
  return {
    ...row,
    logo_url: row.logo_url,
    tolerancia_minutos: numero(row.tolerancia_minutos, 15),
    retardos_por_falta: numero(row.retardos_por_falta, 3),
    pago_septimo_dia: Boolean(row.pago_septimo_dia),
    pin_kiosco: pinKioscoDe(row.pin_kiosco),
    requerir_prueba_vida: row.requerir_prueba_vida !== false,
    factor_hora_extra_doble: numero(row.factor_hora_extra_doble, 2),
    factor_hora_extra_triple: numero(row.factor_hora_extra_triple, 3),
  };
}

function mapObra(row: Obra): Obra {
  return {
    ...row,
    latitud: row.latitud == null ? null : numero(row.latitud),
    longitud: row.longitud == null ? null : numero(row.longitud),
    radio_metros: numero(row.radio_metros, 150),
    direccion: row.direccion ?? "",
  };
}

function mapHorario(row: Horario): Horario {
  return {
    ...row,
    hora_entrada: hora(row.hora_entrada),
    hora_salida: hora(row.hora_salida),
    dias_laborales: dias(row.dias_laborales),
  };
}

function mapTrabajador(row: Trabajador): Trabajador {
  return {
    ...row,
    salario_diario: numero(row.salario_diario),
    infonavit_semanal: numero(row.infonavit_semanal),
    prestamo_semanal: numero(row.prestamo_semanal),
    descriptor_facial: descriptor(row.descriptor_facial),
  };
}

function mapFestivo(row: DiaFestivo): DiaFestivo {
  return {
    ...row,
    fecha: row.fecha.slice(0, 10),
    factor_pago: numero(row.factor_pago, 3),
  };
}

function mapIncidencia(row: Incidencia): Incidencia {
  return { ...row, fecha: row.fecha.slice(0, 10) };
}

export async function cargarEmpresaRemota(): Promise<EmpresaConfig> {
  const supabase = getBrowserClient();
  const { data, error } = await supabase
    .from("empresa_config")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) fallo(error.message);
  if (data) return mapEmpresa(data);

  const { data: creada, error: errorInsert } = await supabase
    .from("empresa_config")
    .insert(EMPRESA_INICIAL)
    .select("*")
    .single();
  if (errorInsert) fallo(errorInsert.message);
  return mapEmpresa(creada);
}

export async function guardarEmpresaRemota(empresa: EmpresaConfig): Promise<void> {
  const supabase = getBrowserClient();
  const { error } = await supabase.from("empresa_config").upsert(empresa);
  if (error) fallo(error.message);
}

export async function subirLogo(empresaId: string, dataUrl: string): Promise<string> {
  const supabase = getBrowserClient();
  const ruta = `empresa-${empresaId}.jpg`;
  const { error } = await supabase.storage.from("logos").upload(ruta, dataUrlABlob(dataUrl), {
    upsert: true,
    contentType: "image/jpeg",
  });
  if (error) fallo(error.message);
  const { data } = supabase.storage.from("logos").getPublicUrl(ruta);
  return `${data.publicUrl}?v=${Date.now()}`;
}

export async function subirFotoRostro(trabajadorId: string, dataUrl: string): Promise<string> {
  const supabase = getBrowserClient();
  const ruta = `rostros/${trabajadorId}.jpg`;
  const { error } = await supabase.storage.from("logos").upload(ruta, dataUrlABlob(dataUrl), {
    upsert: true,
    contentType: "image/jpeg",
  });
  if (error) fallo(error.message);
  const { data } = supabase.storage.from("logos").getPublicUrl(ruta);
  return `${data.publicUrl}?v=${Date.now()}`;
}

export async function subirEvidencia(registroId: string, dataUrl: string): Promise<string> {
  return subirBlobEvidencia(registroId, dataUrlABlob(dataUrl));
}

export async function subirBlobEvidencia(registroId: string, foto: Blob): Promise<string> {
  const supabase = getBrowserClient();
  const ruta = `checadas/${registroId}.jpg`;
  const { error } = await supabase.storage.from("evidencias").upload(ruta, foto, {
    upsert: true,
    contentType: foto.type || "image/jpeg",
  });
  if (error) fallo(error.message);
  return ruta;
}

const COLUMNAS_TRABAJADOR_KIOSCO =
  "id, numero_empleado, nombre_completo, puesto, obra_id, horario_id, descriptor_facial, activo";

export async function cargarDatosKiosco(): Promise<DatosOperacion> {
  const supabase = getBrowserClient();
  const desde = `${sumarDias(fechaMX(new Date()), -2)}T00:00:00-06:00`;
  const [obras, trabajadores, registros] = await Promise.all([
    supabase
      .from("obras")
      .select("id, nombre, codigo_obra, direccion, latitud, longitud, radio_metros, activa, created_at")
      .eq("activa", true)
      .order("nombre"),
    supabase.from("trabajadores").select(COLUMNAS_TRABAJADOR_KIOSCO).eq("activo", true).order("numero_empleado"),
    supabase
      .from("registros_checadas")
      .select("id, trabajador_id, obra_id, tipo, fecha_hora, latitud, longitud, dentro_geocerca, foto_evidencia_url, origen, synced")
      .gte("fecha_hora", desde)
      .order("fecha_hora"),
  ]);
  for (const resultado of [obras, trabajadores, registros]) {
    if (resultado.error) fallo(resultado.error.message);
  }

  return {
    obras: (obras.data ?? []).map(mapObra),
    horarios: [],
    trabajadores: (trabajadores.data ?? []).map((fila) => ({
      id: fila.id,
      numero_empleado: fila.numero_empleado,
      nombre_completo: fila.nombre_completo,
      puesto: fila.puesto,
      obra_id: fila.obra_id,
      horario_id: fila.horario_id,
      descriptor_facial: descriptor(fila.descriptor_facial),
      activo: fila.activo,
      salario_diario: 0,
      infonavit_semanal: 0,
      prestamo_semanal: 0,
      foto_url: null,
      created_at: "",
    })),
    festivos: [],
    registros: registros.data ?? [],
    incidencias: [],
    ajustes: [],
  };
}

export async function cargarDatosRemotos(): Promise<DatosOperacion> {
  const supabase = getBrowserClient();
  const desde = `${sumarDias(fechaMX(new Date()), -120)}T00:00:00-06:00`;
  const [obras, horarios, trabajadores, festivos, registros, incidencias, ajustes] = await Promise.all([
    supabase.from("obras").select("*").order("nombre"),
    supabase.from("horarios").select("*").order("nombre"),
    supabase.from("trabajadores").select("*").order("numero_empleado"),
    supabase.from("dias_festivos").select("*").order("fecha"),
    supabase.from("registros_checadas").select("*").gte("fecha_hora", desde).order("fecha_hora"),
    supabase.from("incidencias").select("*").order("fecha"),
    supabase.from("ajustes_nomina_semanal").select("*").order("semana_inicio"),
  ]);

  for (const resultado of [obras, horarios, trabajadores, festivos, registros, incidencias, ajustes]) {
    if (resultado.error) fallo(resultado.error.message);
  }

  let horariosListos = (horarios.data ?? []).map(mapHorario);
  if (horariosListos.length === 0) {
    const { error } = await supabase.from("horarios").insert(HORARIOS_BASE);
    if (error) fallo(error.message);
    horariosListos = HORARIOS_BASE;
  }

  return {
    obras: (obras.data ?? []).map(mapObra),
    horarios: horariosListos,
    trabajadores: (trabajadores.data ?? []).map(mapTrabajador),
    festivos: (festivos.data ?? []).map(mapFestivo),
    registros: registros.data ?? [],
    incidencias: (incidencias.data ?? []).map(mapIncidencia),
    ajustes: (ajustes.data ?? []).map(mapAjuste),
  };
}

function mapAjuste(row: AjusteNominaSemanal): AjusteNominaSemanal {
  return {
    ...row,
    semana_inicio: row.semana_inicio.slice(0, 10),
    horas_extra_dobles: numero(row.horas_extra_dobles),
    horas_extra_triples: numero(row.horas_extra_triples),
    bonos_destajo: numero(row.bonos_destajo),
    deduccion_prestamo: numero(row.deduccion_prestamo),
    deduccion_infonavit: numero(row.deduccion_infonavit),
    otras_deducciones: numero(row.otras_deducciones),
  };
}

export async function guardarAjusteRemoto(ajuste: AjusteNominaSemanal): Promise<void> {
  const supabase = getBrowserClient();
  const { error } = await supabase.from("ajustes_nomina_semanal").upsert(ajuste);
  if (error) fallo(error.message);
}

export async function guardarObraRemota(obra: Obra): Promise<void> {
  const supabase = getBrowserClient();
  const { error } = await supabase.from("obras").upsert(obra);
  if (error) fallo(error.message);
}

export async function eliminarObraRemota(id: string): Promise<void> {
  const supabase = getBrowserClient();
  const { error } = await supabase.from("obras").delete().eq("id", id);
  if (error) fallo(error.message);
}

export async function guardarTrabajadorRemoto(trabajador: Trabajador): Promise<void> {
  const supabase = getBrowserClient();
  const { error } = await supabase.from("trabajadores").upsert(trabajador);
  if (error) fallo(error.message);
}

export async function guardarFestivoRemoto(festivo: DiaFestivo): Promise<void> {
  const supabase = getBrowserClient();
  const { error } = await supabase.from("dias_festivos").upsert(festivo);
  if (error) fallo(error.message);
}

export async function eliminarFestivoRemoto(id: string): Promise<void> {
  const supabase = getBrowserClient();
  const { error } = await supabase.from("dias_festivos").delete().eq("id", id);
  if (error) fallo(error.message);
}

export async function insertarFestivosRemotos(festivos: DiaFestivo[]): Promise<void> {
  if (festivos.length === 0) return;
  const supabase = getBrowserClient();
  const { error } = await supabase.from("dias_festivos").insert(festivos);
  if (error) fallo(error.message);
}

export async function guardarIncidenciaRemota(incidencia: Incidencia): Promise<void> {
  const supabase = getBrowserClient();
  const { error } = await supabase.from("incidencias").upsert(incidencia);
  if (error) fallo(error.message);
}

export async function insertarChecadaRemota(registro: RegistroChecada): Promise<void> {
  const supabase = getBrowserClient();
  const instante = new Date(registro.fecha_hora).getTime();
  if (Number.isFinite(instante)) {
    const desde = new Date(instante - 120_000).toISOString();
    const hasta = new Date(instante + 120_000).toISOString();
    const { data, error: consulta } = await supabase
      .from("registros_checadas")
      .select("id")
      .eq("trabajador_id", registro.trabajador_id)
      .gte("fecha_hora", desde)
      .lte("fecha_hora", hasta)
      .limit(1);
    if (consulta) fallo(consulta.message);
    if (data && data.length > 0) fallo("Checada duplicada en menos de 2 minutos");
  }
  const { error } = await supabase.from("registros_checadas").insert(registro);
  if (error) fallo(error.message);
}
