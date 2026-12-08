"use client";

import { MapPin, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Aviso, PageHeader } from "@/components/page-header";
import { useDatos } from "@/context/DataContext";
import type { Obra } from "@/types/database";
import { botonPeligro, botonPrimario, botonSecundario, campoClass } from "@/lib/ui";

interface Formulario {
  id: string;
  nombre: string;
  codigo_obra: string;
  direccion: string;
  latitud: string;
  longitud: string;
  radio_metros: string;
  activa: boolean;
  created_at: string;
}

function vacio(): Formulario {
  return {
    id: crypto.randomUUID(),
    nombre: "",
    codigo_obra: "",
    direccion: "",
    latitud: "",
    longitud: "",
    radio_metros: "150",
    activa: true,
    created_at: new Date().toISOString(),
  };
}

function desdeObra(obra: Obra): Formulario {
  return {
    id: obra.id,
    nombre: obra.nombre,
    codigo_obra: obra.codigo_obra,
    direccion: obra.direccion,
    latitud: obra.latitud == null ? "" : String(obra.latitud),
    longitud: obra.longitud == null ? "" : String(obra.longitud),
    radio_metros: String(obra.radio_metros),
    activa: obra.activa,
    created_at: obra.created_at,
  };
}

export default function ObrasPage() {
  const { ready, obras, guardarObra, eliminarObra } = useDatos();
  const [form, setForm] = useState<Formulario | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [gps, setGps] = useState(false);
  const [guardando, setGuardando] = useState(false);

  function usarUbicacion() {
    if (!navigator.geolocation) {
      setError("Este navegador no expone geolocalización.");
      return;
    }
    setGps(true);
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (posicion) => {
        setForm((actual) =>
          actual
            ? {
                ...actual,
                latitud: posicion.coords.latitude.toFixed(6),
                longitud: posicion.coords.longitude.toFixed(6),
              }
            : actual,
        );
        setGps(false);
      },
      () => {
        setError("No se pudo leer el GPS. Autoriza la ubicación e inténtalo de nuevo.");
        setGps(false);
      },
      { enableHighAccuracy: true, timeout: 12000 },
    );
  }

  async function guardar(evento: FormEvent) {
    evento.preventDefault();
    if (!form) return;
    const radio = Number(form.radio_metros);
    const latitud = form.latitud.trim() === "" ? null : Number(form.latitud);
    const longitud = form.longitud.trim() === "" ? null : Number(form.longitud);
    if (!form.nombre.trim() || !form.codigo_obra.trim()) {
      setError("El nombre y el código de obra son obligatorios.");
      return;
    }
    if (!Number.isInteger(radio) || radio <= 0 || radio > 5000) {
      setError("El radio de la geocerca debe ser un entero entre 1 y 5000 metros.");
      return;
    }
    if ((latitud != null && !Number.isFinite(latitud)) || (longitud != null && !Number.isFinite(longitud))) {
      setError("Latitud y longitud deben ser coordenadas válidas.");
      return;
    }
    setGuardando(true);
    setError(null);
    try {
      await guardarObra({
        id: form.id,
        nombre: form.nombre.trim(),
        codigo_obra: form.codigo_obra.trim().toUpperCase(),
        direccion: form.direccion.trim(),
        latitud,
        longitud,
        radio_metros: radio,
        activa: form.activa,
        created_at: form.created_at,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la obra");
    } finally {
      setGuardando(false);
    }
  }

  async function borrar() {
    if (!form) return;
    setError(null);
    try {
      await eliminarObra(form.id);
      setForm(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo eliminar la obra");
    }
  }

  if (!ready) return <div className="h-40 animate-pulse rounded-2xl border border-line bg-card" />;

  return (
    <div>
      <PageHeader
        titulo="Obras"
        descripcion="Frentes de trabajo, geocerca y radio de checada para el kiosco."
        acciones={
          <button type="button" className={botonPrimario} onClick={() => { setError(null); setForm(vacio()); }}>
            <Plus className="h-4 w-4" />
            Nueva obra
          </button>
        }
      />
      <Aviso texto={error} />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <section className="overflow-hidden rounded-2xl border border-line bg-card">
          {obras.length === 0 ? <p className="p-4 text-sm text-muted">Aún no hay frentes registrados.</p> : null}
          <ul>
            {obras.map((obra) => (
              <li key={obra.id} className="border-b border-line last:border-b-0">
                <button
                  type="button"
                  onClick={() => { setError(null); setForm(desdeObra(obra)); }}
                  className={`flex w-full flex-col items-start px-4 py-3 text-left ${form?.id === obra.id ? "bg-brand-soft" : "hover:bg-brand-soft/60"}`}
                >
                  <span className="font-medium text-foreground">
                    {obra.nombre}{" "}
                    <span className="text-xs font-semibold text-muted">{obra.codigo_obra}</span>
                  </span>
                  <span className="text-xs text-muted">
                    {obra.direccion || "Sin dirección"} · radio {obra.radio_metros} m
                    {obra.activa ? "" : " · inactiva"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>

        {form ? (
          <form className="grid content-start gap-4 rounded-2xl border border-line bg-card p-4" onSubmit={(evento) => void guardar(evento)}>
            <label className="text-sm font-medium text-foreground">
              Nombre
              <input className={`${campoClass} mt-1`} value={form.nombre} onChange={(evento) => setForm({ ...form, nombre: evento.target.value })} required />
            </label>
            <label className="text-sm font-medium text-foreground">
              Código de obra
              <input className={`${campoClass} mt-1`} value={form.codigo_obra} onChange={(evento) => setForm({ ...form, codigo_obra: evento.target.value })} required />
            </label>
            <label className="text-sm font-medium text-foreground">
              Dirección
              <input className={`${campoClass} mt-1`} value={form.direccion} onChange={(evento) => setForm({ ...form, direccion: evento.target.value })} />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-sm font-medium text-foreground">
                Latitud
                <input className={`${campoClass} mt-1`} value={form.latitud} onChange={(evento) => setForm({ ...form, latitud: evento.target.value })} />
              </label>
              <label className="text-sm font-medium text-foreground">
                Longitud
                <input className={`${campoClass} mt-1`} value={form.longitud} onChange={(evento) => setForm({ ...form, longitud: evento.target.value })} />
              </label>
            </div>
            <button type="button" className={botonSecundario} onClick={usarUbicacion} disabled={gps}>
              <MapPin className="h-4 w-4" />
              {gps ? "Leyendo GPS…" : "Usar mi ubicación GPS actual"}
            </button>
            <label className="text-sm font-medium text-foreground">
              Radio de geocerca (metros)
              <input className={`${campoClass} mt-1`} inputMode="numeric" value={form.radio_metros} onChange={(evento) => setForm({ ...form, radio_metros: evento.target.value })} />
            </label>
            <label className="flex items-center gap-2 text-sm font-medium text-foreground">
              <input type="checkbox" checked={form.activa} onChange={(evento) => setForm({ ...form, activa: evento.target.checked })} />
              Obra activa
            </label>
            <div className="flex flex-wrap gap-2">
              <button type="submit" className={botonPrimario} disabled={guardando}>
                {guardando ? "Guardando…" : "Guardar obra"}
              </button>
              <button type="button" className={botonPeligro} onClick={() => void borrar()}>
                Eliminar
              </button>
            </div>
            {form.latitud && form.longitud ? (
              <a
                className="text-sm font-medium text-brand underline"
                href={`https://maps.google.com/?q=${encodeURIComponent(`${form.latitud},${form.longitud}`)}`}
                target="_blank"
                rel="noreferrer"
              >
                Ver en el mapa
              </a>
            ) : null}
          </form>
        ) : (
          <p className="rounded-2xl border border-dashed border-line p-4 text-sm text-muted">
            Selecciona un frente o crea uno nuevo.
          </p>
        )}
      </div>
    </div>
  );
}
