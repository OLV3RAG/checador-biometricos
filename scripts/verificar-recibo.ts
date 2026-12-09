import assert from "node:assert/strict";
import { construirRecibos } from "../src/lib/pdf-recibo";
import type { EmpresaConfig, Trabajador } from "../src/types/database";
import type { ResultadoNominaTrabajador } from "../src/lib/nomina-engine";

const empresa: EmpresaConfig = {
  id: "11111111-1111-4111-8111-111111111111",
  nombre_comercial: "Taller del Norte",
  razon_social: "Taller del Norte S.A. de C.V.",
  rfc: "TNO010101AAA",
  logo_url: null,
  color_primario: "#0F3D6E",
  tolerancia_minutos: 15,
  retardos_por_falta: 3,
  pago_septimo_dia: true,
  pin_kiosco: "1234",
  requerir_prueba_vida: true,
  factor_hora_extra_doble: 2,
  factor_hora_extra_triple: 3,
  updated_at: "2026-12-08T00:00:00.000Z",
};

const trabajador: Trabajador = {
  id: "t1",
  numero_empleado: "1001",
  nombre_completo: "Juan Albañil",
  puesto: "Albañil",
  salario_diario: 600,
  obra_id: "o1",
  horario_id: "h1",
  descriptor_facial: null,
  foto_url: null,
  activo: true,
  infonavit_semanal: 0,
  prestamo_semanal: 0,
  created_at: "2026-12-01T00:00:00.000Z",
};

const resultado: ResultadoNominaTrabajador = {
  trabajadorId: "t1",
  dias: [
    { fecha: "2026-12-07", estado: "ASISTENCIA", justificada: false, conGoce: false, minutosRetardo: 0, pago: 600, notas: null },
    { fecha: "2026-12-08", estado: "RETARDO", justificada: false, conGoce: false, minutosRetardo: 12, pago: 600, notas: null },
    { fecha: "2026-12-09", estado: "FALTA", justificada: false, conGoce: false, minutosRetardo: 0, pago: 0, notas: null },
    { fecha: "2026-12-10", estado: "PENDIENTE", justificada: false, conGoce: false, minutosRetardo: 0, pago: 0, notas: null },
    { fecha: "2026-12-11", estado: "PENDIENTE", justificada: false, conGoce: false, minutosRetardo: 0, pago: 0, notas: null },
    { fecha: "2026-12-12", estado: "PENDIENTE", justificada: false, conGoce: false, minutosRetardo: 0, pago: 0, notas: null },
  ],
  diasTrabajados: 2,
  retardos: 1,
  retardosQueAcumulan: 1,
  faltasGeneradasPorRetardos: 0,
  faltasDirectas: 1,
  faltasInjustificadas: 1,
  pagoDias: 1200,
  pagoFestivos: 0,
  septimoDia: 200,
  descuentoRetardos: 0,
  pagoHorasExtra: 150,
  bonosDestajo: 100,
  deduccionPrestamo: 50,
  deduccionInfonavit: 80,
  otrasDeducciones: 20,
  totalPercepciones: 1650,
  totalDeducciones: 150,
  salarioNetoSemanal: 1500,
  salarioEstimadoSemanal: 3200,
};

async function main() {
const doc = await construirRecibos([
  {
    empresa,
    trabajador,
    obraNombre: "Frente Norte",
    lunes: "2026-12-07",
    sabado: "2026-12-12",
    resultado,
  },
]);
const salida = doc.output();
assert.ok(salida.startsWith("%PDF"));
assert.match(salida, /Taller del Norte/);
assert.match(salida, /Juan/);
assert.match(salida, /Total neto a pagar/);
assert.match(salida, /Firma de conformidad/);
assert.equal(doc.getNumberOfPages(), 1);

const varios = await construirRecibos([
  {
    empresa,
    trabajador,
    obraNombre: "Frente Norte",
    lunes: "2026-12-07",
    sabado: "2026-12-12",
    resultado,
  },
  {
    empresa,
    trabajador: { ...trabajador, id: "t2", nombre_completo: "Ana Oficial", numero_empleado: "1002" },
    obraNombre: "Frente Norte",
    lunes: "2026-12-07",
    sabado: "2026-12-12",
    resultado,
  },
]);
assert.equal(varios.getNumberOfPages(), 2);
console.log("Recibo PDF verificado");
}

void main();
