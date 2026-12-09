import type {
  DiaFestivo,
  Horario,
  Incidencia,
  RegistroChecada,
  Trabajador,
} from "../types/database";
import {
  diaIso,
  diasLaboralesDeSemana,
  fechaDeInstante,
  minutosDeHora,
  minutosDesdeMedianoche,
  fechaMX,
} from "./dates";

export type EstadoDia =
  | "ASISTENCIA"
  | "RETARDO"
  | "FALTA"
  | "FESTIVO_TRABAJADO"
  | "FESTIVO_DESCANSADO"
  | "INCAPACIDAD"
  | "PERMISO"
  | "PENDIENTE"
  | "NO_LABORAL";

export interface DesgloseDia {
  fecha: string;
  estado: EstadoDia;
  justificada: boolean;
  conGoce: boolean;
  minutosRetardo: number;
  pago: number;
  notas: string | null;
}

export interface ResultadoNominaTrabajador {
  trabajadorId: string;
  dias: DesgloseDia[];
  diasTrabajados: number;
  retardos: number;
  retardosQueAcumulan: number;
  faltasGeneradasPorRetardos: number;
  faltasDirectas: number;
  faltasInjustificadas: number;
  pagoDias: number;
  pagoFestivos: number;
  septimoDia: number;
  descuentoRetardos: number;
  pagoHorasExtra: number;
  bonosDestajo: number;
  deduccionPrestamo: number;
  deduccionInfonavit: number;
  otrasDeducciones: number;
  totalPercepciones: number;
  totalDeducciones: number;
  salarioNetoSemanal: number;
  salarioEstimadoSemanal: number;
}

export interface EntradaNomina {
  trabajadores: Trabajador[];
  horarios: Horario[];
  registros: RegistroChecada[];
  festivos: DiaFestivo[];
  incidencias: Incidencia[];
  lunes: string;
  toleranciaMinutos: number;
  retardosPorFalta: number;
  pagoSeptimoDia: boolean;
  factorHoraExtraDoble?: number;
  factorHoraExtraTriple?: number;
  ajustes?: AjusteNominaCalculo[];
  ahora?: Date;
}

export interface AjusteNominaCalculo {
  trabajador_id: string;
  semana_inicio: string;
  horas_extra_dobles: number;
  horas_extra_triples: number;
  bonos_destajo: number;
  deduccion_prestamo: number;
  deduccion_infonavit: number;
  otras_deducciones: number;
}

const HORARIO_DEFECTO: Horario = {
  id: "horario-defecto",
  nombre: "Jornada de obra",
  hora_entrada: "08:00:00",
  hora_salida: "17:00:00",
  dias_laborales: [1, 2, 3, 4, 5, 6],
};

export const ETIQUETA_ESTADO: Record<EstadoDia, string> = {
  ASISTENCIA: "Asistencia",
  RETARDO: "Retardo",
  FALTA: "Falta",
  FESTIVO_TRABAJADO: "Festivo trabajado",
  FESTIVO_DESCANSADO: "Festivo descansado",
  INCAPACIDAD: "Incapacidad",
  PERMISO: "Permiso",
  PENDIENTE: "Pendiente",
  NO_LABORAL: "No laboral",
};

function redondear(valor: number): number {
  return Math.round((valor + Number.EPSILON) * 100) / 100;
}

function montoNoNegativo(valor: number | undefined): number {
  const numero = Number(valor);
  return redondear(Math.max(0, Number.isFinite(numero) ? numero : 0));
}

function factorPago(valor: number | undefined, respaldo: number): number {
  const numero = Number(valor);
  return redondear(Math.max(0, Number.isFinite(numero) ? numero : respaldo));
}

function esLaboral(horario: Horario, fecha: string): boolean {
  return horario.dias_laborales.includes(diaIso(fecha));
}

function esPendiente(
  fecha: string,
  hoy: string,
  minutosAhora: number,
  horario: Horario,
  tolerancia: number,
): boolean {
  if (fecha > hoy) return true;
  if (fecha < hoy) return false;
  return minutosAhora <= minutosDeHora(horario.hora_entrada) + tolerancia;
}

function dia(
  fecha: string,
  estado: EstadoDia,
  pago: number,
  extra?: Partial<DesgloseDia>,
): DesgloseDia {
  return {
    fecha,
    estado,
    justificada: false,
    conGoce: false,
    minutosRetardo: 0,
    pago: redondear(pago),
    notas: null,
    ...extra,
  };
}

function indiceEntradas(registros: RegistroChecada[]): Map<string, RegistroChecada> {
  const mapa = new Map<string, RegistroChecada>();
  for (const registro of registros) {
    if (registro.tipo !== "ENTRADA") continue;
    const fecha = fechaDeInstante(registro.fecha_hora);
    if (!fecha) continue;
    const clave = `${registro.trabajador_id}|${fecha}`;
    const previa = mapa.get(clave);
    if (!previa || registro.fecha_hora < previa.fecha_hora) mapa.set(clave, registro);
  }
  return mapa;
}

function agruparIncidencias(incidencias: Incidencia[]): Map<string, Incidencia[]> {
  const mapa = new Map<string, Incidencia[]>();
  for (const incidencia of incidencias) {
    const clave = `${incidencia.trabajador_id}|${incidencia.fecha.slice(0, 10)}`;
    const lista = mapa.get(clave);
    if (lista) lista.push(incidencia);
    else mapa.set(clave, [incidencia]);
  }
  return mapa;
}

function clasificar(parametros: {
  fecha: string;
  horario: Horario;
  salario: number;
  festivo?: DiaFestivo;
  incidencias: Incidencia[];
  entrada?: RegistroChecada;
  hoy: string;
  minutosAhora: number;
  tolerancia: number;
}): DesgloseDia {
  const { fecha, horario, salario, festivo, incidencias, entrada, hoy, minutosAhora, tolerancia } =
    parametros;
  const laboral = esLaboral(horario, fecha);
  const pendiente = esPendiente(fecha, hoy, minutosAhora, horario, tolerancia);
  const incapacidad = incidencias.find((item) => item.tipo === "INCAPACIDAD");
  const permisoGoce = incidencias.find((item) => item.tipo === "PERMISO_GOCE");
  const permisoSin = incidencias.find((item) => item.tipo === "PERMISO_SIN_GOCE");
  const falta = incidencias.find((item) => item.tipo === "FALTA");
  const retardo = incidencias.find((item) => item.tipo === "RETARDO");

  if (incapacidad) {
    return dia(fecha, "INCAPACIDAD", 0, { justificada: true, notas: incapacidad.notas });
  }
  if (permisoGoce) {
    return dia(fecha, "PERMISO", salario, {
      justificada: true,
      conGoce: true,
      notas: permisoGoce.notas,
    });
  }
  if (permisoSin) {
    return dia(fecha, "PERMISO", 0, { justificada: true, notas: permisoSin.notas });
  }

  if (entrada) {
    if (festivo) {
      return dia(fecha, "FESTIVO_TRABAJADO", salario * Number(festivo.factor_pago), {
        notas: festivo.descripcion,
      });
    }
    const minutos = minutosDesdeMedianoche(entrada.fecha_hora);
    const inicio = minutosDeHora(horario.hora_entrada);
    if (laboral && minutos > inicio + tolerancia) {
      return dia(fecha, "RETARDO", salario, {
        justificada: retardo?.justificada ?? false,
        minutosRetardo: Math.max(0, minutos - inicio),
        notas: retardo?.notas ?? null,
      });
    }
    return dia(fecha, "ASISTENCIA", salario);
  }

  if (festivo) {
    if (pendiente && !falta) return dia(fecha, "PENDIENTE", 0, { notas: festivo.descripcion });
    const pago = festivo.aplica_descanso_pagado ? salario : 0;
    return dia(fecha, "FESTIVO_DESCANSADO", pago, { notas: festivo.descripcion });
  }

  if (retardo) {
    return dia(fecha, "RETARDO", salario, {
      justificada: retardo.justificada,
      notas: retardo.notas,
    });
  }
  if (falta) {
    return dia(fecha, "FALTA", 0, { justificada: falta.justificada, notas: falta.notas });
  }
  if (!laboral) return dia(fecha, "NO_LABORAL", 0);
  if (pendiente) return dia(fecha, "PENDIENTE", 0);
  return dia(fecha, "FALTA", 0);
}

function proyectarDia(
  actual: DesgloseDia,
  festivo: DiaFestivo | undefined,
  laboral: boolean,
  salario: number,
): DesgloseDia {
  if (actual.estado !== "PENDIENTE") return actual;
  if (festivo) {
    return {
      ...actual,
      estado: "FESTIVO_DESCANSADO",
      pago: redondear(festivo.aplica_descanso_pagado ? salario : 0),
    };
  }
  if (!laboral) return { ...actual, estado: "NO_LABORAL", pago: 0 };
  return { ...actual, estado: "ASISTENCIA", pago: redondear(salario) };
}

interface Totales {
  diasTrabajados: number;
  retardos: number;
  retardosQueAcumulan: number;
  faltasGeneradasPorRetardos: number;
  faltasDirectas: number;
  faltasInjustificadas: number;
  pagoDias: number;
  pagoFestivos: number;
  septimoDia: number;
  descuentoRetardos: number;
  salarioNetoSemanal: number;
}

function totales(
  dias: DesgloseDia[],
  salario: number,
  pagaSeptimo: boolean,
  umbralRetardos: number,
): Totales {
  let diasTrabajados = 0;
  let retardos = 0;
  let retardosQueAcumulan = 0;
  let faltasDirectas = 0;
  let faltasInjustificadas = 0;
  let pagoDias = 0;
  let pagoFestivos = 0;

  for (const item of dias) {
    if (
      item.estado === "ASISTENCIA" ||
      item.estado === "RETARDO" ||
      (item.estado === "PERMISO" && item.conGoce)
    ) {
      diasTrabajados += 1;
      pagoDias += item.pago;
    }
    if (item.estado === "FESTIVO_TRABAJADO") {
      diasTrabajados += 1;
      pagoFestivos += item.pago;
    }
    if (item.estado === "FESTIVO_DESCANSADO") pagoFestivos += item.pago;
    if (item.estado === "RETARDO") {
      retardos += 1;
      if (!item.justificada) retardosQueAcumulan += 1;
    }
    if (item.estado === "FALTA") {
      faltasDirectas += 1;
      if (!item.justificada) faltasInjustificadas += 1;
    }
  }

  const faltasGeneradasPorRetardos = Math.floor(retardosQueAcumulan / umbralRetardos);
  const septimoDia = pagaSeptimo ? redondear((diasTrabajados / 6) * salario) : 0;
  const descuentoRetardos = redondear(faltasGeneradasPorRetardos * salario);
  const salarioNetoSemanal = redondear(
    Math.max(0, pagoDias + pagoFestivos + septimoDia - descuentoRetardos),
  );

  return {
    diasTrabajados,
    retardos,
    retardosQueAcumulan,
    faltasGeneradasPorRetardos,
    faltasDirectas,
    faltasInjustificadas,
    pagoDias: redondear(pagoDias),
    pagoFestivos: redondear(pagoFestivos),
    septimoDia,
    descuentoRetardos,
    salarioNetoSemanal,
  };
}

/**
 * Pre-nómina semanal de obra (lunes a sábado).
 * El séptimo día es proporcional a 6: solo asistencia, retardo, festivo trabajado
 * y permiso con goce generan derecho. El estimado trata los días pendientes como
 * asistencia, y un festivo pendiente como descanso pagado.
 */
export function calcularNominaSemanal(entrada: EntradaNomina): ResultadoNominaTrabajador[] {
  const ahora = entrada.ahora ?? new Date();
  const hoy = fechaMX(ahora);
  const minutosAhora = minutosDesdeMedianoche(ahora.toISOString());
  const tolerancia = Math.max(0, entrada.toleranciaMinutos);
  const umbral = Math.max(1, Math.floor(entrada.retardosPorFalta));
  const lunes = entrada.lunes.slice(0, 10);
  const factorDoble = factorPago(entrada.factorHoraExtraDoble, 2);
  const factorTriple = factorPago(entrada.factorHoraExtraTriple, 3);
  const ajustes = new Map(
    (entrada.ajustes ?? [])
      .filter((ajuste) => ajuste.semana_inicio.slice(0, 10) === lunes)
      .map((ajuste) => [ajuste.trabajador_id, ajuste]),
  );
  const fechas = diasLaboralesDeSemana(lunes);
  const horarios = new Map(entrada.horarios.map((horario) => [horario.id, horario]));
  const festivos = new Map(entrada.festivos.map((festivo) => [festivo.fecha.slice(0, 10), festivo]));
  const incidencias = agruparIncidencias(entrada.incidencias);
  const entradas = indiceEntradas(entrada.registros);

  return entrada.trabajadores.map((trabajador) => {
    const horario = horarios.get(trabajador.horario_id) ?? HORARIO_DEFECTO;
    const salario = redondear(Math.max(0, Number(trabajador.salario_diario) || 0));
    const dias = fechas.map((fecha) =>
      clasificar({
        fecha,
        horario,
        salario,
        festivo: festivos.get(fecha),
        incidencias: incidencias.get(`${trabajador.id}|${fecha}`) ?? [],
        entrada: entradas.get(`${trabajador.id}|${fecha}`),
        hoy,
        minutosAhora,
        tolerancia,
      }),
    );
    const reales = totales(dias, salario, entrada.pagoSeptimoDia, umbral);
    const proyectados = dias.map((item) =>
      proyectarDia(item, festivos.get(item.fecha), esLaboral(horario, item.fecha), salario),
    );
    const estimados = totales(proyectados, salario, entrada.pagoSeptimoDia, umbral);
    const complemento = complementar(
      salario,
      trabajador.prestamo_semanal,
      trabajador.infonavit_semanal,
      ajustes.get(trabajador.id),
      factorDoble,
      factorTriple,
    );
    const cerrar = (base: ReturnType<typeof totales>) =>
      redondear(
        Math.max(
          0,
          base.pagoDias +
            base.pagoFestivos +
            base.septimoDia +
            complemento.pagoHorasExtra +
            complemento.bonosDestajo -
            base.descuentoRetardos -
            complemento.deducciones,
        ),
      );

    return {
      trabajadorId: trabajador.id,
      dias,
      ...reales,
      ...complemento,
      totalPercepciones: redondear(
        reales.pagoDias + reales.pagoFestivos + reales.septimoDia + complemento.pagoHorasExtra + complemento.bonosDestajo,
      ),
      totalDeducciones: redondear(reales.descuentoRetardos + complemento.deducciones),
      salarioNetoSemanal: cerrar(reales),
      salarioEstimadoSemanal: cerrar(estimados),
    };
  });
}

function complementar(
  salario: number,
  prestamoFijo: number,
  infonavitFijo: number,
  ajuste: AjusteNominaCalculo | undefined,
  factorDoble: number,
  factorTriple: number,
) {
  const hora = salario / 8;
  const pagoHorasExtra = redondear(
    montoNoNegativo(ajuste?.horas_extra_dobles) * hora * factorDoble +
      montoNoNegativo(ajuste?.horas_extra_triples) * hora * factorTriple,
  );
  const bonosDestajo = montoNoNegativo(ajuste?.bonos_destajo);
  const deduccionPrestamo = redondear(montoNoNegativo(prestamoFijo) + montoNoNegativo(ajuste?.deduccion_prestamo));
  const deduccionInfonavit = redondear(
    montoNoNegativo(infonavitFijo) + montoNoNegativo(ajuste?.deduccion_infonavit),
  );
  const otrasDeducciones = montoNoNegativo(ajuste?.otras_deducciones);
  return {
    pagoHorasExtra,
    bonosDestajo,
    deduccionPrestamo,
    deduccionInfonavit,
    otrasDeducciones,
    deducciones: redondear(deduccionPrestamo + deduccionInfonavit + otrasDeducciones),
  };
}
