"use client";

import { useState, type ChangeEvent, type FormEvent } from "react";
import { Aviso, PageHeader } from "@/components/page-header";
import { useEmpresa } from "@/context/EmpresaContext";
import type { EmpresaConfig } from "@/types/database";
import { parseHex } from "@/lib/color";
import { pinKioscoValido } from "@/lib/pin-kiosco";
import { botonPrimario, campoClass } from "@/lib/ui";

export default function ConfiguracionPage() {
  const { empresa, ready, mode, updateEmpresa, uploadLogo } = useEmpresa();
  const firma = ready ? `${empresa.updated_at}|${empresa.logo_url ?? ""}` : "";
  const [firmaVista, setFirmaVista] = useState("");
  const [draft, setDraft] = useState<EmpresaConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [subiendo, setSubiendo] = useState(false);

  if (firma !== firmaVista) {
    setFirmaVista(firma);
    setDraft((actual) => (actual ? { ...actual, logo_url: empresa.logo_url } : empresa));
  }

  async function onLogo(evento: ChangeEvent<HTMLInputElement>) {
    const archivo = evento.target.files?.[0];
    evento.target.value = "";
    if (!archivo) return;
    setSubiendo(true);
    setError(null);
    try {
      await uploadLogo(archivo);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo subir el logotipo");
    } finally {
      setSubiendo(false);
    }
  }

  async function guardar(evento: FormEvent) {
    evento.preventDefault();
    if (!draft) return;
    const color = draft.color_primario.trim();
    const rfc = draft.rfc.trim().toUpperCase();
    if (!draft.nombre_comercial.trim() || !draft.razon_social.trim()) {
      setError("El nombre comercial y la razón social son obligatorios.");
      return;
    }
    if (!parseHex(color)) {
      setError("El color institucional debe ser hexadecimal, por ejemplo #0F3D6E.");
      return;
    }
    if (!/^[A-ZÑ&]{3,4}\d{6}[A-Z0-9]{3}$/.test(rfc)) {
      setError("El RFC debe tener el formato de 12 o 13 caracteres.");
      return;
    }
    const tolerancia = Number(draft.tolerancia_minutos);
    const retardos = Number(draft.retardos_por_falta);
    if (!Number.isInteger(tolerancia) || tolerancia < 0 || tolerancia > 180) {
      setError("La tolerancia debe ser un entero entre 0 y 180 minutos.");
      return;
    }
    if (!Number.isInteger(retardos) || retardos < 1 || retardos > 30) {
      setError("Los retardos por falta deben ser un entero entre 1 y 30.");
      return;
    }
    const pin = draft.pin_kiosco.trim();
    if (!pinKioscoValido(pin)) {
      setError("El PIN del kiosco debe tener 4 o 6 dígitos.");
      return;
    }
    const factorDoble = Number(draft.factor_hora_extra_doble);
    const factorTriple = Number(draft.factor_hora_extra_triple);
    if (!Number.isFinite(factorDoble) || factorDoble < 0 || factorDoble > 10) {
      setError("El factor de hora extra doble debe estar entre 0 y 10.");
      return;
    }
    if (!Number.isFinite(factorTriple) || factorTriple < 0 || factorTriple > 10) {
      setError("El factor de hora extra triple debe estar entre 0 y 10.");
      return;
    }
    setGuardando(true);
    setError(null);
    try {
      await updateEmpresa({
        nombre_comercial: draft.nombre_comercial.trim(),
        razon_social: draft.razon_social.trim(),
        rfc,
        color_primario: color,
        tolerancia_minutos: tolerancia,
        retardos_por_falta: retardos,
        pago_septimo_dia: draft.pago_septimo_dia,
        pin_kiosco: pin,
        requerir_prueba_vida: draft.requerir_prueba_vida,
        factor_hora_extra_doble: factorDoble,
        factor_hora_extra_triple: factorTriple,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la configuración");
    } finally {
      setGuardando(false);
    }
  }

  if (!ready || !draft) return <div className="h-40 animate-pulse rounded-2xl border border-line bg-card" />;

  return (
    <div>
      <PageHeader
        titulo="Identidad de constructora"
        descripcion="Marca blanca: el nombre, el logotipo y el color se aplican al tablero, al kiosco y a la raya exportada."
      />
      <Aviso texto={error} />
      <form className="grid max-w-3xl gap-5 rounded-2xl border border-line bg-card p-5" onSubmit={(evento) => void guardar(evento)}>
        <div className="flex flex-wrap items-center gap-4">
          {draft.logo_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={draft.logo_url} alt={draft.nombre_comercial} className="h-16 w-16 rounded-xl bg-white object-contain p-1" />
          ) : (
            <span className="grid h-16 w-16 place-items-center rounded-xl bg-brand text-xl font-semibold text-brand-foreground">
              {draft.nombre_comercial.trim().charAt(0).toUpperCase() || "•"}
            </span>
          )}
          <label className="text-sm font-medium text-foreground">
            Logotipo
            <input className="mt-1 block text-sm" type="file" accept="image/png,image/jpeg,image/webp" onChange={(evento) => void onLogo(evento)} disabled={subiendo} />
            <span className="mt-1 block text-xs text-muted">{subiendo ? "Subiendo…" : "PNG, JPG o WebP"}</span>
          </label>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <label className="text-sm font-medium text-foreground">
            Nombre comercial
            <input className={`${campoClass} mt-1`} value={draft.nombre_comercial} onChange={(evento) => setDraft({ ...draft, nombre_comercial: evento.target.value })} required />
          </label>
          <label className="text-sm font-medium text-foreground">
            Razón social
            <input className={`${campoClass} mt-1`} value={draft.razon_social} onChange={(evento) => setDraft({ ...draft, razon_social: evento.target.value })} required />
          </label>
          <label className="text-sm font-medium text-foreground">
            RFC
            <input className={`${campoClass} mt-1`} value={draft.rfc} onChange={(evento) => setDraft({ ...draft, rfc: evento.target.value.toUpperCase() })} required />
          </label>
          <label className="text-sm font-medium text-foreground">
            Color institucional
            <span className="mt-1 flex gap-2">
              <input type="color" value={parseHex(draft.color_primario) ? draft.color_primario : "#0F3D6E"} onChange={(evento) => setDraft({ ...draft, color_primario: evento.target.value })} aria-label="Elegir color" className="h-11 w-14 cursor-pointer rounded-lg border border-line bg-card" />
              <input className={campoClass} value={draft.color_primario} onChange={(evento) => setDraft({ ...draft, color_primario: evento.target.value })} />
            </span>
          </label>
          <label className="text-sm font-medium text-foreground">
            Tolerancia de retardo (minutos)
            <input className={`${campoClass} mt-1`} inputMode="numeric" value={draft.tolerancia_minutos} onChange={(evento) => setDraft({ ...draft, tolerancia_minutos: Number(evento.target.value) })} />
          </label>
          <label className="text-sm font-medium text-foreground">
            Retardos que generan una falta
            <input className={`${campoClass} mt-1`} inputMode="numeric" value={draft.retardos_por_falta} onChange={(evento) => setDraft({ ...draft, retardos_por_falta: Number(evento.target.value) })} />
          </label>
          <label className="text-sm font-medium text-foreground">
            Factor hora extra doble
            <input className={`${campoClass} mt-1`} inputMode="decimal" value={draft.factor_hora_extra_doble} onChange={(evento) => setDraft({ ...draft, factor_hora_extra_doble: Number(evento.target.value) })} />
            <span className="mt-1 block text-xs text-muted">Se multiplica por salario diario / 8.</span>
          </label>
          <label className="text-sm font-medium text-foreground">
            Factor hora extra triple
            <input className={`${campoClass} mt-1`} inputMode="decimal" value={draft.factor_hora_extra_triple} onChange={(evento) => setDraft({ ...draft, factor_hora_extra_triple: Number(evento.target.value) })} />
          </label>
          <label className="text-sm font-medium text-foreground">
            PIN del kiosco
            <input
              className={`${campoClass} mt-1`}
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              value={draft.pin_kiosco}
              onChange={(evento) => setDraft({ ...draft, pin_kiosco: evento.target.value.replace(/\D/g, "").slice(0, 6) })}
            />
            <span className="mt-1 block text-xs text-muted">4 o 6 dígitos. Se pide una vez al abrir la terminal de obra.</span>
          </label>
        </div>

        <label className="flex items-center gap-2 text-sm font-medium text-foreground">
          <input type="checkbox" checked={draft.pago_septimo_dia} onChange={(evento) => setDraft({ ...draft, pago_septimo_dia: evento.target.checked })} />
          Pagar séptimo día proporcional
        </label>
        <label className="flex items-center gap-2 text-sm font-medium text-foreground">
          <input
            type="checkbox"
            checked={draft.requerir_prueba_vida}
            onChange={(evento) => setDraft({ ...draft, requerir_prueba_vida: evento.target.checked })}
          />
          Exigir prueba de vida en el kiosco (parpadeo o giro de cabeza)
        </label>

        <p className="text-xs text-muted">
          {mode === "supabase"
            ? "Los cambios se guardan en Supabase."
            : "Sin variables de Supabase, esta identidad se guarda en el navegador. El esquema está en supabase/schema.sql."}
        </p>
        <div>
          <button type="submit" className={botonPrimario} disabled={guardando}>
            {guardando ? "Guardando…" : "Guardar identidad"}
          </button>
        </div>
      </form>
    </div>
  );
}
