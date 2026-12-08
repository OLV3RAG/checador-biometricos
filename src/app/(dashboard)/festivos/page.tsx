"use client";

import { useState, type FormEvent } from "react";
import { Aviso, PageHeader } from "@/components/page-header";
import { useDatos } from "@/context/DataContext";
import type { DiaFestivo } from "@/types/database";
import { formatoFechaCorta } from "@/lib/dates";
import { anioDeFecha, festivosOficialesMexico } from "@/lib/festivos-mx";
import { botonPrimario, botonSecundario, campoClass } from "@/lib/ui";
import { useAhora } from "@/hooks/use-tiempo";

export default function FestivosPage() {
  const { ready, festivos, guardarFestivo, eliminarFestivo, importarFestivos } = useDatos();
  const ahora = useAhora(60_000);
  const anioActual = ahora ? anioDeFecha(ahora) : null;
  const [anio, setAnio] = useState<number | null>(null);
  const [fecha, setFecha] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [factor, setFactor] = useState("3");
  const [descanso, setDescanso] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const anioSeleccionado = anio ?? anioActual;

  async function cargarOficiales() {
    if (!anioSeleccionado) return;
    setError(null);
    try {
      const agregados = await importarFestivos(
        festivosOficialesMexico(anioSeleccionado).map((festivo) => ({
          ...festivo,
          id: crypto.randomUUID(),
        })),
      );
      setAviso(
        agregados === 0
          ? `Los festivos oficiales de ${anioSeleccionado} ya estaban cargados.`
          : `Se agregaron ${agregados} festivos de ${anioSeleccionado}.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar los festivos");
    }
  }

  async function agregar(evento: FormEvent) {
    evento.preventDefault();
    const factorPago = Number(factor);
    if (!fecha || !descripcion.trim()) {
      setError("La fecha y la descripción son obligatorias.");
      return;
    }
    if (!Number.isFinite(factorPago) || factorPago < 0) {
      setError("El factor de pago debe ser un número mayor o igual a cero.");
      return;
    }
    setError(null);
    try {
      await guardarFestivo({
        id: crypto.randomUUID(),
        fecha,
        descripcion: descripcion.trim(),
        factor_pago: factorPago,
        aplica_descanso_pagado: descanso,
      });
      setFecha("");
      setDescripcion("");
      setFactor("3");
      setDescanso(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar el festivo");
    }
  }

  async function actualizar(festivo: DiaFestivo, patch: Partial<DiaFestivo>) {
    setError(null);
    try {
      await guardarFestivo({ ...festivo, ...patch });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar el festivo");
    }
  }

  if (!ready) return <div className="h-40 animate-pulse rounded-2xl border border-line bg-card" />;

  return (
    <div>
      <PageHeader
        titulo="Días festivos"
        descripcion="El factor de pago multiplica el salario diario cuando el festivo se trabaja. El descanso pagado cubre el día si no hay checada."
        acciones={
          <div className="flex items-center gap-2">
            <select
              className={campoClass}
              value={anioSeleccionado ?? ""}
              onChange={(evento) => setAnio(Number(evento.target.value))}
              aria-label="Año de festivos oficiales"
            >
              {anioActual
                ? [anioActual - 1, anioActual, anioActual + 1].map((valor) => (
                    <option key={valor} value={valor}>
                      {valor}
                    </option>
                  ))
                : null}
            </select>
            <button type="button" className={botonPrimario} onClick={() => void cargarOficiales()} disabled={!anioSeleccionado}>
              Cargar festivos de México
            </button>
          </div>
        }
      />
      <Aviso texto={error} />
      {aviso ? <p className="mb-4 text-sm text-muted">{aviso}</p> : null}

      <form className="mb-6 grid gap-3 rounded-2xl border border-line bg-card p-4 md:grid-cols-[10rem_1fr_8rem_auto_auto] md:items-end" onSubmit={(evento) => void agregar(evento)}>
        <label className="text-sm font-medium text-foreground">
          Fecha
          <input type="date" className={`${campoClass} mt-1`} value={fecha} onChange={(evento) => setFecha(evento.target.value)} required />
        </label>
        <label className="text-sm font-medium text-foreground">
          Descripción
          <input className={`${campoClass} mt-1`} value={descripcion} onChange={(evento) => setDescripcion(evento.target.value)} required />
        </label>
        <label className="text-sm font-medium text-foreground">
          Factor
          <input className={`${campoClass} mt-1`} inputMode="decimal" value={factor} onChange={(evento) => setFactor(evento.target.value)} />
        </label>
        <label className="flex min-h-11 items-center gap-2 text-sm font-medium text-foreground">
          <input type="checkbox" checked={descanso} onChange={(evento) => setDescanso(evento.target.checked)} />
          Descanso pagado
        </label>
        <button type="submit" className={botonSecundario}>
          Agregar
        </button>
      </form>

      <div className="overflow-x-auto rounded-2xl border border-line bg-card">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-muted">
              <th className="px-4 py-3 font-semibold">Fecha</th>
              <th className="px-4 py-3 font-semibold">Descripción</th>
              <th className="px-4 py-3 font-semibold">Factor de pago</th>
              <th className="px-4 py-3 font-semibold">Descanso pagado</th>
              <th className="px-4 py-3 font-semibold" />
            </tr>
          </thead>
          <tbody>
            {festivos.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-4 py-8 text-center text-muted">
                  No hay festivos. Carga los oficiales de México o agrega uno.
                </td>
              </tr>
            ) : null}
            {festivos.map((festivo) => (
              <tr key={festivo.id} className="border-t border-line">
                <td className="px-4 py-3 text-foreground">{formatoFechaCorta(festivo.fecha)}</td>
                <td className="px-4 py-3 text-foreground">{festivo.descripcion}</td>
                <td className="px-4 py-3">
                  <input
                    className={`${campoClass} max-w-28`}
                    defaultValue={festivo.factor_pago}
                    inputMode="decimal"
                    aria-label={`Factor de ${festivo.descripcion}`}
                    onBlur={(evento) => {
                      const valor = Number(evento.target.value);
                      if (!Number.isFinite(valor) || valor < 0 || valor === festivo.factor_pago) {
                        evento.target.value = String(festivo.factor_pago);
                        return;
                      }
                      void actualizar(festivo, { factor_pago: valor });
                    }}
                  />
                </td>
                <td className="px-4 py-3">
                  <input
                    type="checkbox"
                    checked={festivo.aplica_descanso_pagado}
                    aria-label={`Descanso pagado de ${festivo.descripcion}`}
                    onChange={(evento) => void actualizar(festivo, { aplica_descanso_pagado: evento.target.checked })}
                  />
                </td>
                <td className="px-4 py-3 text-right">
                  <button
                    type="button"
                    className="text-sm font-semibold text-red-700 dark:text-red-200"
                    onClick={() => {
                      void eliminarFestivo(festivo.id).catch((err: unknown) => {
                        setError(err instanceof Error ? err.message : "No se pudo quitar el festivo");
                      });
                    }}
                  >
                    Quitar
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
