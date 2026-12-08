import assert from "node:assert/strict";
import { avanzarVida, crearEstadoVida, giroCabeza, relacionOjos, type PuntoPlano } from "../src/lib/liveness";

function rostro(cerrado = false, giro = 0): PuntoPlano[] {
  const puntos = Array.from({ length: 68 }, () => ({ x: 0, y: 0 }));
  const ojos = [
    [36, 0],
    [39, 40],
    [42, 70],
    [45, 110],
  ] as const;
  for (const [indice, x] of ojos) {
    const punto = puntos[indice];
    if (punto) punto.x = x;
  }
  for (const indice of [37, 38, 40, 41, 43, 44, 46, 47]) {
    const punto = puntos[indice];
    if (!punto) continue;
    const base = indice < 42 ? 20 : 90;
    const arriba = indice === 37 || indice === 38 || indice === 43 || indice === 44;
    punto.x = base;
    punto.y = cerrado ? (arriba ? -1 : 1) : arriba ? -8 : 8;
  }
  const nariz = puntos[30];
  if (nariz) nariz.x = 55 + giro;
  return puntos;
}

const abierto = rostro(false, 0);
assert.ok(relacionOjos(abierto) > 0.2);
assert.ok(relacionOjos(rostro(true, 0)) < relacionOjos(abierto) - 0.07);
assert.ok(Math.abs(giroCabeza(rostro(false, 18))) > 0.09);

let estado = crearEstadoVida();
for (let i = 0; i < 4; i += 1) estado = avanzarVida(estado, abierto, 1000 + i * 140);
const base = estado;
estado = avanzarVida(estado, rostro(true, 0), 1600);
assert.equal(estado.superada, false);
assert.ok(estado.progreso >= 0.55);
estado = avanzarVida(estado, abierto, 1800);
assert.equal(estado.superada, true);

let giro = crearEstadoVida();
for (let i = 0; i < 4; i += 1) giro = avanzarVida(giro, abierto, 2000 + i * 140);
giro = avanzarVida(giro, rostro(false, 2), 2600);
assert.equal(giro.superada, false);
giro = avanzarVida(giro, rostro(false, 18), 2740);
giro = avanzarVida(giro, rostro(false, 18), 2880);
assert.equal(giro.superada, true);
assert.equal(base.superada, false);

console.log("Prueba de vida verificada");
