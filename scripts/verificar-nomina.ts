import assert from "node:assert/strict";
import { fechaMX, lunesDe, diaIso, sumarDias } from "../src/lib/dates";
import { distanciaMetros } from "../src/lib/geo";
import { festivosOficialesMexico } from "../src/lib/festivos-mx";
import { calcularNominaSemanal } from "../src/lib/nomina-engine";
import type { DiaFestivo, Horario, Incidencia, RegistroChecada, Trabajador } from "../src/types/database";

const horario: Horario = {
  id: "h1",
  nombre: "Jornada de obra",
  hora_entrada: "08:00:00",
  hora_salida: "17:00:00",
  dias_laborales: [1, 2, 3, 4, 5, 6],
};

const miercolesTarde = new Date("2026-12-09T16:00:00-06:00");
const miercolesTemprano = new Date("2026-12-09T08:10:00-06:00");

function persona(salario = 600): Trabajador {
  return {
    id: "t1",
    numero_empleado: "1",
    nombre_completo: "Prueba",
    puesto: "Albañil",
    salario_diario: salario,
    obra_id: "o1",
    horario_id: "h1",
    descriptor_facial: null,
    foto_url: null,
    activo: true,
    infonavit_semanal: 0,
    prestamo_semanal: 0,
    created_at: "2026-01-01T00:00:00.000Z",
  };
}

function entrada(fecha: string, hora: string): RegistroChecada {
  return {
    id: `${fecha}-${hora}`,
    trabajador_id: "t1",
    obra_id: "o1",
    tipo: "ENTRADA",
    fecha_hora: new Date(`${fecha}T${hora}:00-06:00`).toISOString(),
    latitud: null,
    longitud: null,
    dentro_geocerca: true,
    foto_evidencia_url: null,
    origen: "KIOSCO",
    synced: true,
  };
}

function incidencia(fecha: string, tipo: Incidencia["tipo"], justificada = false): Incidencia {
  return {
    id: `${tipo}-${fecha}`,
    trabajador_id: "t1",
    fecha,
    tipo,
    justificada,
    notas: null,
    created_at: "2026-12-09T12:00:00.000Z",
  };
}

function calcular(opciones: {
  registros?: RegistroChecada[];
  festivos?: DiaFestivo[];
  incidencias?: Incidencia[];
  ahora?: Date;
  horarios?: Horario[];
  pagoSeptimoDia?: boolean;
  toleranciaMinutos?: number;
  retardosPorFalta?: number;
}) {
  const [resultado] = calcularNominaSemanal({
    trabajadores: [persona()],
    horarios: opciones.horarios ?? [horario],
    registros: opciones.registros ?? [],
    festivos: opciones.festivos ?? [],
    incidencias: opciones.incidencias ?? [],
    lunes: "2026-12-07",
    toleranciaMinutos: opciones.toleranciaMinutos ?? 15,
    retardosPorFalta: opciones.retardosPorFalta ?? 3,
    pagoSeptimoDia: opciones.pagoSeptimoDia ?? true,
    ahora: opciones.ahora ?? miercolesTarde,
  });
  if (!resultado) throw new Error("Sin resultado");
  return resultado;
}

assert.equal(fechaMX(miercolesTarde), "2026-12-09");
assert.equal(lunesDe("2026-12-09"), "2026-12-07");
assert.equal(diaIso("2026-12-13"), 7);
assert.equal(sumarDias("2026-12-07", 6), "2026-12-13");

const soloLunes = calcular({ registros: [entrada("2026-12-07", "07:50")] });
assert.equal(soloLunes.dias[0]?.estado, "ASISTENCIA");
assert.equal(soloLunes.dias[1]?.estado, "FALTA");
assert.equal(soloLunes.dias[2]?.estado, "FALTA");
assert.equal(soloLunes.dias[3]?.estado, "PENDIENTE");
assert.equal(soloLunes.diasTrabajados, 1);
assert.equal(soloLunes.septimoDia, 100);
assert.equal(soloLunes.salarioNetoSemanal, 700);
assert.equal(soloLunes.salarioEstimadoSemanal, 2800);

const tresRetardos = calcular({
  registros: [entrada("2026-12-07", "08:27"), entrada("2026-12-08", "08:27"), entrada("2026-12-09", "08:27")],
});
assert.equal(tresRetardos.retardos, 3);
assert.equal(tresRetardos.faltasGeneradasPorRetardos, 1);
assert.equal(tresRetardos.descuentoRetardos, 600);
assert.equal(tresRetardos.salarioNetoSemanal, 1500);
assert.equal(tresRetardos.salarioEstimadoSemanal, 3600);

const festivoTrabajado = calcular({
  registros: [entrada("2026-12-07", "07:50")],
  festivos: [{ id: "f", fecha: "2026-12-07", descripcion: "Puente", factor_pago: 3, aplica_descanso_pagado: true }],
});
assert.equal(festivoTrabajado.dias[0]?.estado, "FESTIVO_TRABAJADO");
assert.equal(festivoTrabajado.pagoFestivos, 1800);
assert.equal(festivoTrabajado.salarioNetoSemanal, 1900);

const festivoDescanso = calcular({
  festivos: [{ id: "f", fecha: "2026-12-07", descripcion: "Puente", factor_pago: 3, aplica_descanso_pagado: true }],
});
assert.equal(festivoDescanso.dias[0]?.estado, "FESTIVO_DESCANSADO");
assert.equal(festivoDescanso.diasTrabajados, 0);
assert.equal(festivoDescanso.salarioNetoSemanal, 600);

const permiso = calcular({ incidencias: [incidencia("2026-12-07", "PERMISO_GOCE", true)] });
assert.equal(permiso.dias[0]?.estado, "PERMISO");
assert.equal(permiso.dias[0]?.conGoce, true);
assert.equal(permiso.salarioNetoSemanal, 700);

const incapacidad = calcular({ incidencias: [incidencia("2026-12-07", "INCAPACIDAD", true)] });
assert.equal(incapacidad.dias[0]?.estado, "INCAPACIDAD");
assert.equal(incapacidad.dias[0]?.pago, 0);

const justificados = calcular({
  registros: [entrada("2026-12-07", "08:27"), entrada("2026-12-08", "08:27"), entrada("2026-12-09", "08:27")],
  incidencias: [
    incidencia("2026-12-07", "RETARDO", true),
    incidencia("2026-12-08", "RETARDO", true),
    incidencia("2026-12-09", "RETARDO", true),
  ],
});
assert.equal(justificados.retardosQueAcumulan, 0);
assert.equal(justificados.faltasGeneradasPorRetardos, 0);
assert.equal(justificados.salarioNetoSemanal, 2100);

assert.equal(calcular({ registros: [entrada("2026-12-07", "08:14")] }).dias[0]?.estado, "ASISTENCIA");
assert.equal(calcular({ registros: [entrada("2026-12-07", "08:16")] }).dias[0]?.estado, "RETARDO");

const temprano = calcular({ ahora: miercolesTemprano });
assert.equal(temprano.dias[2]?.estado, "PENDIENTE");
const faltaRegistrada = calcular({
  ahora: miercolesTemprano,
  incidencias: [incidencia("2026-12-09", "FALTA")],
});
assert.equal(faltaRegistrada.dias[2]?.estado, "FALTA");

const sabadoLibre = calcular({
  horarios: [{ ...horario, dias_laborales: [1, 2, 3, 4, 5] }],
});
assert.equal(sabadoLibre.dias[5]?.estado, "NO_LABORAL");

const sinSeptimo = calcular({
  registros: [entrada("2026-12-07", "07:50")],
  pagoSeptimoDia: false,
});
assert.equal(sinSeptimo.septimoDia, 0);
assert.equal(sinSeptimo.salarioNetoSemanal, 600);

const oficiales = festivosOficialesMexico(2026).map((festivo) => festivo.fecha);
assert.deepEqual(oficiales, [
  "2026-01-01",
  "2026-02-02",
  "2026-03-16",
  "2026-05-01",
  "2026-09-16",
  "2026-11-16",
  "2026-12-25",
]);

assert.ok(distanciaMetros(19.43, -99.13, 19.43, -99.13) < 1);

console.log("Nómina verificada");
