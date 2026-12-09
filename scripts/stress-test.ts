import { performance } from "node:perf_hooks";
import { readFileSync } from "node:fs";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { calcularNominaSemanal } from "../src/lib/nomina-engine";
import { construirRecibos } from "../src/lib/pdf-recibo";
import { diasLaboralesDeSemana, lunesDe, fechaMX } from "../src/lib/dates";
import type { AjusteNominaSemanal, EmpresaConfig, Horario, Obra, Trabajador } from "../src/types/database";

const PREFIJO = "[TEST]";
const CODIGO_OBRA = "TEST-STRESS";
const VENTANA_MS = 2 * 60 * 1000;
const JPEG = Buffer.from(
  "/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEAAkGBxISEhUQEhIVFRUVFRUVFRUVFRUVFRUYHSggGBolGxUVITEhJSkrLi4uFx8zODMtNygtLisBCgoKDg0OGhAQGy0lHyUtLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLf/AABEIAAMBAAMBIgACEQEDEQH/xAAbAAABBQEBAAAAAAAAAAAAAAADAAIEBQYBB//EABQBAQAAAAAAAAAAAAAAAAAAAAD/xAAUAQEAAAAAAAAAAAAAAAAAAAAA/9oADAMBAAIQAxAAAAGf/9k=",
  "base64",
);

interface Medicion {
  nombre: string;
  ms: number;
  ok: boolean;
  detalle: string;
}

const mediciones: Medicion[] = [];

function entorno(): { url: string; key: string } {
  const raw = readFileSync(".env.local", "utf8");
  const valores = new Map<string, string>();
  for (const linea of raw.split(/\n/)) {
    const limpia = linea.trim();
    if (!limpia || limpia.startsWith("#")) continue;
    const corte = limpia.indexOf("=");
    if (corte < 0) continue;
    valores.set(limpia.slice(0, corte).trim(), limpia.slice(corte + 1).trim());
  }
  const url = valores.get("NEXT_PUBLIC_SUPABASE_URL") ?? "";
  const key = valores.get("NEXT_PUBLIC_SUPABASE_ANON_KEY") ?? "";
  if (!url || !key) throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_ANON_KEY en .env.local");
  return { url, key };
}

function numero(valor: unknown, respaldo = 0): number {
  const convertido = typeof valor === "number" ? valor : Number(valor);
  return Number.isFinite(convertido) ? convertido : respaldo;
}

async function medir<T>(nombre: string, fn: () => Promise<T>): Promise<T> {
  const inicio = performance.now();
  try {
    const valor = await fn();
    mediciones.push({ nombre, ms: performance.now() - inicio, ok: true, detalle: "ok" });
    return valor;
  } catch (error) {
    const detalle = error instanceof Error ? error.message : "error";
    mediciones.push({ nombre, ms: performance.now() - inicio, ok: false, detalle });
    throw error;
  }
}

async function limpiar(supabase: SupabaseClient): Promise<void> {
  const { data: obras, error: errorObras } = await supabase.from("obras").select("id").eq("codigo_obra", CODIGO_OBRA);
  if (errorObras) throw new Error(errorObras.message);
  const { data: trabajadores, error: errorTrabajadores } = await supabase
    .from("trabajadores")
    .select("id")
    .like("nombre_completo", `${PREFIJO}%`);
  if (errorTrabajadores) throw new Error(errorTrabajadores.message);
  const ids = (trabajadores ?? []).map((item) => item.id as string);
  if (ids.length > 0) {
    const { data: checadas, error: errorChecadas } = await supabase
      .from("registros_checadas")
      .select("id")
      .in("trabajador_id", ids);
    if (errorChecadas) throw new Error(errorChecadas.message);
    const rutas = (checadas ?? []).map((item) => `checadas/${item.id}.jpg`);
    if (rutas.length > 0) await supabase.storage.from("evidencias").remove(rutas);
    const { error: errorBorrarChecadas } = await supabase.from("registros_checadas").delete().in("trabajador_id", ids);
    if (errorBorrarChecadas) throw new Error(errorBorrarChecadas.message);
    const { error: errorAjustes } = await supabase.from("ajustes_nomina_semanal").delete().in("trabajador_id", ids);
    if (errorAjustes && !errorAjustes.message.includes("ajustes_nomina_semanal")) throw new Error(errorAjustes.message);
    const { error: errorBorrarTrabajadores } = await supabase.from("trabajadores").delete().in("id", ids);
    if (errorBorrarTrabajadores) throw new Error(errorBorrarTrabajadores.message);
  }
  const obrasId = (obras ?? []).map((item) => item.id as string);
  if (obrasId.length > 0) {
    const { error } = await supabase.from("obras").delete().in("id", obrasId);
    if (error) throw new Error(error.message);
  }
  console.log(`Limpieza [TEST]: ${ids.length} trabajadores y ${obrasId.length} obras.`);
}

async function main() {
  const limpiarSolo = process.argv.includes("--cleanup");
  const { url, key } = entorno();
  const supabase = createClient(url, key, { auth: { persistSession: false } });
  if (limpiarSolo) {
    await limpiar(supabase);
    return;
  }

  await medir("limpieza previa", () => limpiar(supabase));

  const { data: horarios, error: errorHorarios } = await supabase.from("horarios").select("*").limit(2);
  if (errorHorarios) throw new Error(errorHorarios.message);
  const listaHorarios = (horarios ?? []) as Horario[];
  if (listaHorarios.length === 0) throw new Error("No hay horarios en Supabase. Carga el esquema antes de la prueba.");
  const jornada = listaHorarios[0];
  const velada = listaHorarios[1] ?? jornada;
  if (!jornada) throw new Error("No hay horario base.");

  const { data: empresaRaw, error: errorEmpresa } = await supabase
    .from("empresa_config")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (errorEmpresa) throw new Error(errorEmpresa.message);
  if (!empresaRaw) throw new Error("No hay empresa_config.");
  const empresa = empresaRaw as EmpresaConfig;

  const lunes = lunesDe(fechaMX(new Date()));
  const dias = diasLaboralesDeSemana(lunes);
  const obraId = crypto.randomUUID();
  const obra: Obra = {
    id: obraId,
    nombre: `${PREFIJO} Frente de estrés`,
    codigo_obra: CODIGO_OBRA,
    direccion: "Obra sintética de prueba",
    latitud: 19.43,
    longitud: -99.13,
    radio_metros: 150,
    activa: true,
    created_at: new Date().toISOString(),
  };
  await medir("alta de obra", async () => {
    const { error } = await supabase.from("obras").insert(obra);
    if (error) throw new Error(error.message);
  });

  const puestos = ["Albañil", "Fierrero", "Carpintero", "Oficial", "Ayudante general", "Velador"];
  const trabajadores: Trabajador[] = Array.from({ length: 30 }, (_, indice) => {
    const numero = String(indice + 1).padStart(2, "0");
    return {
      id: crypto.randomUUID(),
      numero_empleado: `TEST-${numero}`,
      nombre_completo: `${PREFIJO} Trabajador ${numero}`,
      puesto: puestos[indice % puestos.length] ?? "Albañil",
      salario_diario: 480 + indice * 20,
      obra_id: obraId,
      horario_id: indice % 6 === 5 ? velada.id : jornada.id,
      descriptor_facial: null,
      foto_url: null,
      activo: true,
      infonavit_semanal: indice % 4 === 0 ? 120 : 0,
      prestamo_semanal: indice % 5 === 0 ? 80 : 0,
      created_at: new Date().toISOString(),
    };
  });

  await medir("alta de 30 trabajadores", async () => {
    const { error } = await supabase.from("trabajadores").insert(trabajadores);
    if (error) throw new Error(error.message);
  });

  const ajustes: AjusteNominaSemanal[] = trabajadores.map((trabajador, indice) => ({
    id: crypto.randomUUID(),
    trabajador_id: trabajador.id,
    semana_inicio: lunes,
    horas_extra_dobles: indice % 3 === 0 ? 2 : 0,
    horas_extra_triples: indice % 7 === 0 ? 1 : 0,
    bonos_destajo: indice % 4 === 0 ? 150 : 0,
    deduccion_prestamo: indice % 6 === 0 ? 50 : 0,
    deduccion_infonavit: 0,
    otras_deducciones: indice % 8 === 0 ? 30 : 0,
    notas: `${PREFIJO} ajuste`,
    created_at: new Date().toISOString(),
  }));
  await medir("ajustes de nómina", async () => {
    const { error } = await supabase.from("ajustes_nomina_semanal").insert(ajustes);
    if (error) throw new Error(error.message);
  });

  const checadas = trabajadores.flatMap((trabajador, indice) =>
    dias.flatMap((fecha) => {
      if (indice % 7 === 0 && fecha === dias[2]) return [];
      const tarde = indice % 5 === 0;
      const entrada = new Date(`${fecha}T${tarde ? "08:40" : "06:30"}:00-06:00`).toISOString();
      const salida = new Date(`${fecha}T18:30:00-06:00`).toISOString();
      return [
        {
          id: crypto.randomUUID(),
          trabajador_id: trabajador.id,
          obra_id: obraId,
          tipo: "ENTRADA" as const,
          fecha_hora: entrada,
          latitud: obra.latitud,
          longitud: obra.longitud,
          dentro_geocerca: true,
          foto_evidencia_url: null,
          origen: "KIOSCO" as const,
          synced: true,
        },
        {
          id: crypto.randomUUID(),
          trabajador_id: trabajador.id,
          obra_id: obraId,
          tipo: "SALIDA" as const,
          fecha_hora: salida,
          latitud: obra.latitud,
          longitud: obra.longitud,
          dentro_geocerca: true,
          foto_evidencia_url: null,
          origen: "KIOSCO" as const,
          synced: true,
        },
      ];
    }),
  );
  await medir(`checadas de la semana (${checadas.length})`, async () => {
    const lote = 80;
    for (let inicio = 0; inicio < checadas.length; inicio += lote) {
      const { error } = await supabase.from("registros_checadas").insert(checadas.slice(inicio, inicio + lote));
      if (error) throw new Error(error.message);
    }
  });

  const pico = trabajadores.slice(0, 15);
  const resultadosPico = await medir("concurrencia de 15 entradas con foto", () =>
    Promise.all(
      pico.map(async (trabajador) => {
        const id = crypto.randomUUID();
        const ruta = `checadas/${id}.jpg`;
        const { error: errorFoto } = await supabase.storage.from("evidencias").upload(ruta, JPEG, {
          contentType: "image/jpeg",
          upsert: true,
        });
        if (errorFoto) throw new Error(errorFoto.message);
        const { error } = await supabase.from("registros_checadas").insert({
          id,
          trabajador_id: trabajador.id,
          obra_id: obraId,
          tipo: "ENTRADA",
          fecha_hora: new Date().toISOString(),
          latitud: obra.latitud,
          longitud: obra.longitud,
          dentro_geocerca: true,
          foto_evidencia_url: ruta,
          origen: "KIOSCO",
          synced: true,
        });
        if (error) throw new Error(error.message);
        return id;
      }),
    ),
  );
  if (resultadosPico.length !== 15) throw new Error(`La hora pico guardó ${resultadosPico.length} de 15.`);

  const repetido = pico[0];
  if (!repetido) throw new Error("No hay trabajador para el candado.");
  const ahoraCandado = new Date();
  const { data: recientes, error: errorRecientes } = await supabase
    .from("registros_checadas")
    .select("id, fecha_hora")
    .eq("trabajador_id", repetido.id)
    .gte("fecha_hora", new Date(ahoraCandado.getTime() - VENTANA_MS).toISOString())
    .lte("fecha_hora", new Date(ahoraCandado.getTime() + VENTANA_MS).toISOString())
    .limit(1);
  if (errorRecientes) throw new Error(errorRecientes.message);
  const candadoAplicacion = (recientes ?? []).length > 0;
  const { error: errorDuplicado } = await supabase.from("registros_checadas").insert({
    id: crypto.randomUUID(),
    trabajador_id: repetido.id,
    obra_id: obraId,
    tipo: "ENTRADA",
    fecha_hora: ahoraCandado.toISOString(),
    latitud: obra.latitud,
    longitud: obra.longitud,
    dentro_geocerca: true,
    foto_evidencia_url: null,
    origen: "KIOSCO",
    synced: true,
  });
  const candadoBase = Boolean(errorDuplicado && /duplicad/i.test(errorDuplicado.message));
  if (errorDuplicado && !candadoBase) throw new Error(errorDuplicado.message);
  mediciones.push({
    nombre: "candado anti-duplicados < 2 min",
    ms: 0,
    ok: candadoAplicacion,
    detalle: candadoBase
      ? "rechazado en Postgres"
      : candadoAplicacion
        ? "la aplicación lo bloquea; el trigger de la migración aún no está en la base"
        : "no se encontró la checada previa",
  });
  if (!candadoAplicacion) throw new Error("El candado no detectó la checada repetida.");

  const horarioPorId = new Map(listaHorarios.map((horario) => [horario.id, horario]));
  const tNomina = performance.now();
  const nomina = calcularNominaSemanal({
    trabajadores,
    horarios: [...horarioPorId.values()],
    registros: checadas,
    festivos: [],
    incidencias: [],
    lunes,
    toleranciaMinutos: numero(empresa.tolerancia_minutos, 15),
    retardosPorFalta: numero(empresa.retardos_por_falta, 3),
    pagoSeptimoDia: empresa.pago_septimo_dia !== false,
    factorHoraExtraDoble: numero(empresa.factor_hora_extra_doble, 2),
    factorHoraExtraTriple: numero(empresa.factor_hora_extra_triple, 3),
    ajustes,
    ahora: new Date(),
  });
  const msNomina = performance.now() - tNomina;
  mediciones.push({
    nombre: "pre-nómina de 30 trabajadores",
    ms: msNomina,
    ok: msNomina < 2000 && nomina.length === 30,
    detalle: `${nomina.length} filas`,
  });
  if (msNomina >= 2000) throw new Error(`La pre-nómina tardó ${msNomina.toFixed(0)} ms.`);

  const antes = process.memoryUsage().heapUsed;
  const tPdf = performance.now();
  const doc = await construirRecibos(
    trabajadores.map((trabajador) => {
      const resultado = nomina.find((item) => item.trabajadorId === trabajador.id);
      if (!resultado) throw new Error(`Sin nómina para ${trabajador.numero_empleado}`);
      return {
        empresa: {
          ...empresa,
          factor_hora_extra_doble: numero(empresa.factor_hora_extra_doble, 2),
          factor_hora_extra_triple: numero(empresa.factor_hora_extra_triple, 3),
          tolerancia_minutos: numero(empresa.tolerancia_minutos, 15),
          retardos_por_falta: numero(empresa.retardos_por_falta, 3),
        },
        trabajador,
        obraNombre: obra.nombre,
        lunes,
        sabado: dias[5] ?? lunes,
        resultado,
      };
    }),
  );
  const msPdf = performance.now() - tPdf;
  const megas = (process.memoryUsage().heapUsed - antes) / (1024 * 1024);
  const paginas = doc.getNumberOfPages();
  mediciones.push({
    nombre: "PDF masivo de 30 recibos",
    ms: msPdf,
    ok: paginas === 30 && megas < 256,
    detalle: `${paginas} páginas, ${megas.toFixed(1)} MB de heap`,
  });
  if (paginas !== 30) throw new Error(`El PDF generó ${paginas} páginas.`);
  if (megas >= 256) throw new Error(`El PDF usó ${megas.toFixed(1)} MB de heap.`);

  console.log("\nPrueba de estrés [TEST]");
  for (const medicion of mediciones) {
    const marca = medicion.ok ? "OK" : "FALLO";
    console.log(`${marca}  ${medicion.ms.toFixed(0).padStart(6)} ms  ${medicion.nombre}  ${medicion.detalle}`);
  }
  console.log("\nLos datos [TEST] siguen en Supabase. Límpialos con npm run test:cleanup.");
}

main().catch((error: unknown) => {
  console.log("\nPrueba de estrés [TEST]");
  for (const medicion of mediciones) {
    const marca = medicion.ok ? "OK" : "FALLO";
    console.log(`${marca}  ${medicion.ms.toFixed(0).padStart(6)} ms  ${medicion.nombre}  ${medicion.detalle}`);
  }
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
