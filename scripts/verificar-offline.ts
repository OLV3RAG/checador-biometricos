import assert from "node:assert/strict";
import {
  drenarCola,
  esChecadaDuplicada,
  esFallaDeRed,
  pendienteARegistro,
  type ChecadaPendiente,
} from "../src/lib/offline-queue";

function item(id: string, hora: string): ChecadaPendiente {
  return {
    id,
    trabajador_id: "t1",
    obra_id: "o1",
    tipo: "ENTRADA",
    fecha_hora: hora,
    latitud: 19.4,
    longitud: -99.2,
    dentro_geocerca: true,
    origen: "KIOSCO",
    foto: null,
  };
}

assert.equal(esFallaDeRed(new TypeError("Failed to fetch"), true), true);
assert.equal(esFallaDeRed(new Error("permission denied for table registros_checadas"), true), false);
assert.equal(esFallaDeRed(new Error("permission denied for table registros_checadas"), false), true);
assert.equal(esChecadaDuplicada(new Error("duplicate key value violates unique constraint")), true);

const registro = pendienteARegistro(item("a", "2026-12-08T18:00:00.000Z"));
assert.equal(registro.synced, false);
assert.equal(registro.foto_evidencia_url, null);
assert.equal(registro.fecha_hora, "2026-12-08T18:00:00.000Z");

async function main() {
const cola = [item("b", "2026-12-08T18:01:00.000Z"), item("a", "2026-12-08T18:00:00.000Z")];
const publicados: string[] = [];
await assert.rejects(
  () =>
    drenarCola(
      async () => [...cola].sort((a, b) => a.fecha_hora.localeCompare(b.fecha_hora)),
      async (pendiente) => {
        publicados.push(pendiente.id);
        if (pendiente.id === "b") throw new Error("Failed to fetch");
      },
      async (id) => {
        const indice = cola.findIndex((pendiente) => pendiente.id === id);
        if (indice >= 0) cola.splice(indice, 1);
      },
      () => true,
    ),
  /Failed to fetch/,
);
assert.deepEqual(publicados, ["a", "b"]);
assert.deepEqual(
  cola.map((pendiente) => pendiente.id),
  ["b"],
);

let consultas = 0;
const vacia = await drenarCola(
  async () => {
    consultas += 1;
    return [];
  },
  async () => undefined,
  async () => undefined,
  () => false,
);
assert.equal(vacia, 0);
assert.equal(consultas, 1);

console.log("Cola offline verificada");
}

void main();
