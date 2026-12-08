"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Marca } from "@/components/marca";
import { useEmpresa } from "@/context/EmpresaContext";
import { getBrowserClient } from "@/lib/supabase/client";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { botonPrimario, campoClass } from "@/lib/ui";

function destinoTrasEntrar(): string {
  const next = new URLSearchParams(window.location.search).get("next");
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/login") || next.startsWith("/kiosco")) {
    return "/";
  }
  return next;
}

export default function LoginPage() {
  const { ready } = useEmpresa();
  const router = useRouter();
  const [correo, setCorreo] = useState("");
  const [clave, setClave] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function entrar(evento: FormEvent) {
    evento.preventDefault();
    if (!isSupabaseConfigured()) {
      setError("Faltan las variables de Supabase para iniciar sesión.");
      return;
    }
    setEnviando(true);
    setError(null);
    const { error: fallo } = await getBrowserClient().auth.signInWithPassword({
      email: correo.trim(),
      password: clave,
    });
    if (fallo) {
      setEnviando(false);
      setError("Correo o contraseña incorrectos.");
      return;
    }
    router.push(destinoTrasEntrar());
    router.refresh();
  }

  return (
    <div className="grid min-h-dvh place-items-center bg-background px-4 py-10">
      <form
        className="w-full max-w-md rounded-3xl border border-line bg-card p-8 shadow-xl"
        onSubmit={(evento) => void entrar(evento)}
      >
        {ready ? <Marca detalle="Acceso de oficina" /> : <div className="h-12 animate-pulse rounded-xl bg-brand-soft" />}
        <h1 className="mt-8 text-2xl font-semibold text-foreground">Iniciar sesión</h1>
        <p className="mt-2 text-sm text-muted">
          El tablero, la asistencia y la configuración requieren una cuenta. El kiosco de obra se abre con su PIN.
        </p>
        <label className="mt-6 block text-sm font-medium text-foreground">
          Correo
          <input
            className={`${campoClass} mt-1`}
            type="email"
            autoComplete="username"
            value={correo}
            onChange={(evento) => setCorreo(evento.target.value)}
            required
          />
        </label>
        <label className="mt-4 block text-sm font-medium text-foreground">
          Contraseña
          <input
            className={`${campoClass} mt-1`}
            type="password"
            autoComplete="current-password"
            value={clave}
            onChange={(evento) => setClave(evento.target.value)}
            required
          />
        </label>
        {error ? <p className="mt-4 text-sm font-medium text-red-700 dark:text-red-200">{error}</p> : null}
        <button type="submit" className={`${botonPrimario} mt-6 w-full`} disabled={enviando || !ready}>
          {enviando ? "Entrando…" : "Entrar"}
        </button>
      </form>
    </div>
  );
}
