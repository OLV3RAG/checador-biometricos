import type { EmpresaConfig, Obra, Trabajador } from "../types/database";
import { etiquetaDia, formatoFechaCorta } from "./dates";
import { ETIQUETA_ESTADO, type ResultadoNominaTrabajador } from "./nomina-engine";

export interface FilaRaya {
  trabajador: Trabajador;
  obra: Obra | undefined;
  resultado: ResultadoNominaTrabajador;
}

function slug(valor: string): string {
  const limpio = valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return limpio || "raya";
}

export async function exportarRayaSemanal(parametros: {
  empresa: EmpresaConfig;
  lunes: string;
  sabado: string;
  filas: FilaRaya[];
}): Promise<void> {
  const XLSX = await import("xlsx");
  const encabezadosDias = parametros.filas[0]?.resultado.dias.map((_, indice) => etiquetaDia(indice)) ?? [
    "Lun",
    "Mar",
    "Mié",
    "Jue",
    "Vie",
    "Sáb",
  ];
  const columnas = [
    "No. empleado",
    "Nombre",
    "Puesto",
    "Obra",
    "Salario diario",
    ...encabezadosDias,
    "Días trabajados",
    "Retardos",
    "Faltas directas",
    "Faltas por retardos",
    "Salario base",
    "Séptimo día",
    "Festivos",
    "Horas extra",
    "Bonos/Destajo",
    "Faltas por retardos",
    "Préstamos",
    "Infonavit",
    "Otras deducciones",
    "Neto devengado",
    "Neto estimado",
  ];

  const cuerpo = parametros.filas.map(({ trabajador, obra, resultado }) => [
    trabajador.numero_empleado,
    trabajador.nombre_completo,
    trabajador.puesto,
    obra?.nombre ?? "",
    trabajador.salario_diario,
    ...resultado.dias.map((item) => ETIQUETA_ESTADO[item.estado]),
    resultado.diasTrabajados,
    resultado.retardos,
    resultado.faltasDirectas,
    resultado.faltasGeneradasPorRetardos,
    resultado.pagoDias,
    resultado.septimoDia,
    resultado.pagoFestivos,
    resultado.pagoHorasExtra,
    resultado.bonosDestajo,
    resultado.descuentoRetardos,
    resultado.deduccionPrestamo,
    resultado.deduccionInfonavit,
    resultado.otrasDeducciones,
    resultado.salarioNetoSemanal,
    resultado.salarioEstimadoSemanal,
  ]);

  const totales = parametros.filas.reduce(
    (acumulado, fila) => {
      acumulado.devengado += fila.resultado.salarioNetoSemanal;
      acumulado.estimado += fila.resultado.salarioEstimadoSemanal;
      return acumulado;
    },
    { devengado: 0, estimado: 0 },
  );

  const hoja = [
    [parametros.empresa.nombre_comercial],
    [`${parametros.empresa.razon_social} · RFC ${parametros.empresa.rfc}`],
    [
      `Raya semanal ${formatoFechaCorta(parametros.lunes)} – ${formatoFechaCorta(parametros.sabado)}`,
    ],
    [
      "El neto estimado proyecta días pendientes como asistencia y festivos pendientes como descanso pagado.",
    ],
    [],
    columnas,
    ...cuerpo,
    [],
    columnas.map((columna, indice) => {
      if (indice === 3) return "Totales";
      if (indice === columnas.length - 2) return Math.round(totales.devengado * 100) / 100;
      if (indice === columnas.length - 1) return Math.round(totales.estimado * 100) / 100;
      return columna ? "" : "";
    }),
  ];

  const libro = XLSX.utils.book_new();
  const ws = XLSX.utils.aoa_to_sheet(hoja);
  ws["!cols"] = columnas.map((columna) => ({ wch: Math.max(14, columna.length + 2) }));
  XLSX.utils.book_append_sheet(libro, ws, "Raya");
  XLSX.writeFile(
    libro,
    `raya-${slug(parametros.empresa.nombre_comercial)}-${parametros.lunes}.xlsx`,
  );
}
