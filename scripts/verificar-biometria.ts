import assert from "node:assert/strict";
import { distanciaEuclidea, identificarRostro, UMBRAL_ROSTRO } from "../src/lib/biometria";

const base = Array.from({ length: 128 }, () => 0);
const cerca = base.map((valor, indice) => (indice === 0 ? UMBRAL_ROSTRO - 0.01 : valor));
const lejos = base.map((valor, indice) => (indice === 0 ? UMBRAL_ROSTRO : valor));

assert.equal(distanciaEuclidea(base, base), 0);
assert.ok(distanciaEuclidea(base, cerca) < UMBRAL_ROSTRO);
assert.ok(distanciaEuclidea(base, lejos) >= UMBRAL_ROSTRO);
const distinto = base.map((valor, indice) => (indice === 0 ? 0.9 : valor));
assert.equal(identificarRostro(cerca, [{ id: "a", descriptor: base }])?.id, "a");
assert.equal(identificarRostro(lejos, [{ id: "a", descriptor: base }]), null);
assert.equal(
  identificarRostro(base, [
    { id: "distinto", descriptor: distinto },
    { id: "mismo", descriptor: base },
  ])?.id,
  "mismo",
);

console.log("Biometría verificada");
