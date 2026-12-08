"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Avatar } from "@/components/avatar";
import { Camara, type CamaraHandle } from "@/components/camara";
import { Marca } from "@/components/marca";
import { useDatos } from "@/context/DataContext";
import { useEmpresa } from "@/context/EmpresaContext";
import { descriptorValido, identificarRostro, type CoincidenciaRostro, type RostroLeido } from "@/lib/biometria";
import { fechaDeInstante, fechaMX, formatoFechaLarga, formatoHora, formatoReloj } from "@/lib/dates";
import { dentroDeRadio, distanciaMetros } from "@/lib/geo";
import { AVISO_SIN_RED, esFallaDeRed } from "@/lib/offline-queue";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { botonPrimario, campoClass, cn } from "@/lib/ui";
import { useMotorBiometrico, useSeguimientoRostro } from "@/hooks/use-biometria";
import { CLAVE_SESION_KIOSCO } from "@/lib/pin-kiosco";
import { useColaKiosco } from "@/hooks/use-cola-kiosco";
import { useAhora } from "@/hooks/use-tiempo";
import type { TipoChecada } from "@/types/database";

interface Comprobante {
  tipo: TipoChecada;
  nombre: string;
  puesto: string;
  numero: string;
  hora: string;
  fecha: string;
  geocerca: "dentro" | "fuera" | "sin";
  foto: string | null;
  enCola: boolean;
}

export default function KioscoPage() {
  const { empresa, ready: empresaLista } = useEmpresa();
  const {
    ready,
    mode,
    obras: obrasRemotas,
    trabajadores: trabajadoresRemotos,
    registros,
    registrarChecada,
    incorporarChecada,
  } = useDatos();
  const cola = useColaKiosco({
    listo: ready,
    mode,
    obras: obrasRemotas,
    trabajadores: trabajadoresRemotos,
    incorporarChecada,
  });
  const obras = !cola.enLinea && cola.catalogo ? cola.catalogo.obras : obrasRemotas;
  const trabajadores = !cola.enLinea && cola.catalogo ? cola.catalogo.trabajadores : trabajadoresRemotos;
  const ahora = useAhora(1000);
  const camaraRef = useRef<CamaraHandle>(null);
  const [obraElegida, setObraElegida] = useState<string | null>(null);
  const [busqueda, setBusqueda] = useState("");
  const [trabajadorId, setTrabajadorId] = useState("");
  const [posicion, setPosicion] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [coincidencia, setCoincidencia] = useState<CoincidenciaRostro | null>(null);
  const [ajeno, setAjeno] = useState(false);
  const [comprobante, setComprobante] = useState<Comprobante | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [pin, setPin] = useState("");
  const [pinError, setPinError] = useState<string | null>(null);
  const [autorizado, setAutorizado] = useState(false);
  const [pinRevisado, setPinRevisado] = useState(false);
  const vigente = useRef(0);
  const motor = useMotorBiometrico(true);

  const obrasActivas = useMemo(() => obras.filter((item) => item.activa), [obras]);
  const obraId = obraElegida ?? obrasActivas[0]?.id ?? "";
  const obra = obrasActivas.find((item) => item.id === obraId) ?? null;

  useEffect(() => {
    if (!empresaLista) return;
    const guardado = window.sessionStorage.getItem(CLAVE_SESION_KIOSCO);
    queueMicrotask(() => {
      setAutorizado(guardado === empresa.pin_kiosco);
      setPinRevisado(true);
    });
  }, [empresa.pin_kiosco, empresaLista]);

  useEffect(() => {
    if (!navigator.geolocation) {
      queueMicrotask(() => setGpsError("Este dispositivo no expone GPS."));
      return;
    }
    const id = navigator.geolocation.watchPosition(
      (lectura) => {
        setPosicion({ lat: lectura.coords.latitude, lng: lectura.coords.longitude });
        setGpsError(null);
      },
      () => setGpsError("Sin permiso de ubicación. La checada puede guardarse de todos modos."),
      { enableHighAccuracy: true, maximumAge: 4000, timeout: 12000 },
    );
    return () => navigator.geolocation.clearWatch(id);
  }, []);

  useEffect(() => {
    if (!comprobante) return;
    const id = window.setTimeout(() => setComprobante(null), 4500);
    return () => window.clearTimeout(id);
  }, [comprobante]);

  const candidatos = useMemo(
    () =>
      trabajadores.flatMap((item) => {
        if (!item.activo || item.obra_id !== obraId || !descriptorValido(item.descriptor_facial)) return [];
        return [{ id: item.id, descriptor: item.descriptor_facial }];
      }),
    [obraId, trabajadores],
  );
  const candidatosRef = useRef(candidatos);
  useEffect(() => {
    candidatosRef.current = candidatos;
  }, [candidatos]);

  useSeguimientoRostro(
    motor.estado === "listo",
    () => camaraRef.current?.video() ?? null,
    () => camaraRef.current?.lienzo() ?? null,
    (rostro: RostroLeido | null) => {
      if (!rostro) {
        if (Date.now() > vigente.current) {
          setCoincidencia((actual) => (actual === null ? actual : null));
          setAjeno((actual) => (actual ? false : actual));
        }
        return;
      }
      const match = identificarRostro(rostro.descriptor, candidatosRef.current);
      if (match) {
        vigente.current = Date.now() + 3000;
        setCoincidencia((actual) => (actual?.id === match.id ? actual : match));
        setAjeno((actual) => (actual ? false : actual));
        return;
      }
      vigente.current = 0;
      setCoincidencia((actual) => (actual === null ? actual : null));
      setAjeno(true);
    },
  );

  const hoy = ahora ? fechaMX(ahora) : null;
  const consulta = busqueda.trim().toLowerCase();
  const cuadrilla = useMemo(
    () =>
      trabajadores.filter((trabajador) => {
        if (!trabajador.activo || trabajador.obra_id !== obraId) return false;
        if (!consulta) return true;
        return (
          trabajador.nombre_completo.toLowerCase().includes(consulta) ||
          trabajador.numero_empleado.includes(consulta)
        );
      }),
    [consulta, obraId, trabajadores],
  );
  const registrosVisibles = useMemo(() => {
    const ids = new Set(registros.map((item) => item.id));
    return [...registros, ...cola.locales.filter((item) => !ids.has(item.id))];
  }, [cola.locales, registros]);
  const identificado =
    trabajadores.find((item) => item.id === coincidencia?.id && item.activo && item.obra_id === obraId) ?? null;
  const manual = trabajadores.find((item) => item.id === trabajadorId && item.obra_id === obraId) ?? null;
  const trabajador = identificado ?? manual;
  const delDia =
    hoy && trabajador
      ? registrosVisibles.filter(
          (registro) =>
            registro.trabajador_id === trabajador.id && fechaDeInstante(registro.fecha_hora) === hoy,
        )
      : [];
  const entrada = delDia.find((registro) => registro.tipo === "ENTRADA");
  const salida = delDia.find((registro) => registro.tipo === "SALIDA");

  const distancia =
    obra && posicion && obra.latitud != null && obra.longitud != null
      ? distanciaMetros(posicion.lat, posicion.lng, obra.latitud, obra.longitud)
      : null;
  const dentro = Boolean(
    obra &&
      posicion &&
      dentroDeRadio(posicion.lat, posicion.lng, obra.latitud, obra.longitud, obra.radio_metros),
  );

  let estadoGps = "Esperando GPS…";
  if (!obra) estadoGps = "Selecciona la obra";
  else if (obra.latitud == null || obra.longitud == null) estadoGps = "Esta obra no tiene geocerca configurada";
  else if (gpsError) estadoGps = gpsError;
  else if (distancia != null) {
    estadoGps = dentro
      ? `Dentro de la geocerca · ${Math.round(distancia)} m`
      : `Fuera de la geocerca · ${Math.round(distancia)} m (radio ${obra.radio_metros} m)`;
  }

  async function registrar(tipo: TipoChecada) {
    if (!obra || !trabajador || !ahora) return;
    setEnviando(true);
    setError(null);
    const foto = camaraRef.current?.capturar() ?? null;
    const instante = new Date();
    const registro = {
      id: crypto.randomUUID(),
      trabajador_id: trabajador.id,
      obra_id: obra.id,
      tipo,
      fecha_hora: instante.toISOString(),
      latitud: posicion?.lat ?? null,
      longitud: posicion?.lng ?? null,
      dentro_geocerca: dentro,
      foto_evidencia_url: foto,
      origen: "KIOSCO" as const,
      synced: true,
    };
    const comprobanteBase = {
      tipo,
      nombre: trabajador.nombre_completo,
      puesto: trabajador.puesto,
      numero: trabajador.numero_empleado,
      hora: formatoReloj(instante),
      fecha: formatoFechaLarga(instante),
      geocerca: obra.latitud == null || obra.longitud == null ? ("sin" as const) : dentro ? ("dentro" as const) : ("fuera" as const),
      foto,
    };
    try {
      if (isSupabaseConfigured() && !cola.enLinea) {
        await cola.guardarSinRed(registro, foto);
        setComprobante({ ...comprobanteBase, enCola: true });
      } else {
        try {
          await registrarChecada(registro);
          setComprobante({ ...comprobanteBase, enCola: false });
        } catch (error) {
          if (!isSupabaseConfigured() || !esFallaDeRed(error)) throw error;
          await cola.guardarSinRed(registro, foto);
          setComprobante({ ...comprobanteBase, enCola: true });
        }
      }
      setTrabajadorId("");
      setCoincidencia(null);
      vigente.current = 0;
      setBusqueda("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo registrar la checada");
    } finally {
      setEnviando(false);
    }
  }

  function validarPin(evento: FormEvent) {
    evento.preventDefault();
    if (pin !== empresa.pin_kiosco) {
      setPinError("PIN incorrecto.");
      return;
    }
    window.sessionStorage.setItem(CLAVE_SESION_KIOSCO, pin);
    setPinError(null);
    setAutorizado(true);
  }

  if (!empresaLista || !pinRevisado) {
    return <div className="grid min-h-dvh place-items-center bg-background text-sm text-muted">Cargando terminal…</div>;
  }

  if (!autorizado) {
    return (
      <div className="grid min-h-dvh place-items-center bg-background px-4">
        <form className="w-full max-w-sm rounded-3xl border border-line bg-card p-8" onSubmit={validarPin}>
          <Marca detalle="Terminal de obra" />
          <h1 className="mt-8 text-2xl font-semibold text-foreground">PIN del kiosco</h1>
          <p className="mt-2 text-sm text-muted">Se pide una vez al abrir esta terminal.</p>
          <label className="mt-6 block text-sm font-medium text-foreground">
            PIN
            <input
              className={`${campoClass} mt-1 text-center text-2xl tracking-[0.4em]`}
              inputMode="numeric"
              autoComplete="off"
              maxLength={6}
              value={pin}
              onChange={(evento) => {
                setPin(evento.target.value.replace(/\D/g, "").slice(0, 6));
                setPinError(null);
              }}
              required
            />
          </label>
          {pinError ? <p className="mt-3 text-sm font-medium text-red-700 dark:text-red-200">{pinError}</p> : null}
          <button type="submit" className={`${botonPrimario} mt-6 w-full`}>
            Entrar
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh flex-col bg-background">
      <header className="flex items-center justify-between gap-4 border-b border-line px-4 py-4 md:px-8">
        <Marca detalle={obra?.nombre ?? "Kiosco de obra"} />
        <div className="text-right">
          <p
            className={cn(
              "mb-1 text-xs font-semibold",
              cola.enLinea ? "text-emerald-700 dark:text-emerald-200" : "text-amber-800 dark:text-amber-100",
            )}
          >
            {cola.enLinea ? "En línea" : "Sin conexión"}
            {" · "}
            {cola.pendientes} {cola.pendientes === 1 ? "pendiente" : "pendientes"}
          </p>
          <p className="text-4xl font-semibold tabular-nums text-foreground md:text-6xl">
            {ahora ? formatoReloj(ahora) : "--:--:--"}
          </p>
          <p className="text-sm text-muted">{ahora ? formatoFechaLarga(ahora) : ""}</p>
        </div>
      </header>
      {cola.avisoCola ? (
        <p className="border-b border-amber-300 bg-amber-50 px-4 py-2 text-sm font-semibold text-amber-950 dark:border-amber-300/40 dark:bg-amber-300/10 dark:text-amber-100">
          {cola.avisoCola}
        </p>
      ) : null}

      <div className="grid flex-1 gap-4 p-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)] lg:p-6">
        <section className="flex min-h-0 flex-col gap-3">
          <label className="text-sm font-semibold text-foreground">
            Obra
            <select
              className={`${campoClass} mt-1 min-h-14 text-base`}
              value={obraId}
              onChange={(evento) => {
                setObraElegida(evento.target.value);
                setTrabajadorId("");
                setCoincidencia(null);
                vigente.current = 0;
                setAjeno(false);
              }}
            >
              {obrasActivas.length === 0 ? <option value="">Sin obras activas</option> : null}
              {obrasActivas.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.nombre}
                </option>
              ))}
            </select>
          </label>
          <input
            className={`${campoClass} min-h-14 text-base`}
            placeholder="Buscar por nombre o número"
            value={busqueda}
            onChange={(evento) => setBusqueda(evento.target.value)}
          />
          <div className="grid flex-1 content-start gap-2 overflow-y-auto sm:grid-cols-2">
            {ready && cuadrilla.length === 0 ? (
              <p className="text-sm text-muted">No hay trabajadores activos en esta obra.</p>
            ) : null}
            {cuadrilla.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTrabajadorId(item.id)}
                className={cn(
                  "flex min-h-20 items-center gap-3 rounded-2xl border px-3 py-3 text-left",
                  item.id === trabajadorId ? "border-brand bg-brand-soft" : "border-line bg-card",
                )}
              >
                <Avatar nombre={item.nombre_completo} foto={item.foto_url} className="h-14 w-14" />
                <span>
                  <span className="block text-base font-semibold text-foreground">{item.nombre_completo}</span>
                  <span className="block text-sm text-muted">
                    {item.numero_empleado} · {item.puesto}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>

        <section className="flex flex-col gap-4">
          <div className="relative">
            <Camara ref={camaraRef} activa espejo />
            {motor.estado === "cargando" ? (
              <div className="absolute inset-0 grid place-items-center rounded-2xl bg-black/70 px-4 text-center text-lg font-semibold text-white">
                Cargando motor biométrico...
              </div>
            ) : null}
            {motor.estado === "error" ? (
              <div className="absolute inset-0 grid content-center justify-items-center gap-3 rounded-2xl bg-black/75 px-4 text-center text-white">
                <p className="text-base font-semibold">No se pudo cargar el motor biométrico.</p>
                <button type="button" className="min-h-11 rounded-lg bg-white px-4 font-semibold text-black" onClick={motor.reintentar}>
                  Reintentar
                </button>
              </div>
            ) : null}
          </div>
          <div aria-live="polite" className="rounded-2xl border border-line bg-card px-4 py-3">
            {identificado ? (
              <div className="flex items-center gap-3">
                <Avatar nombre={identificado.nombre_completo} foto={identificado.foto_url} className="h-16 w-16" />
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-200">
                    Identificado
                  </p>
                  <p className="text-xl font-semibold text-foreground">{identificado.nombre_completo}</p>
                  <p className="text-sm text-muted">
                    {identificado.puesto} · {identificado.numero_empleado}
                  </p>
                </div>
              </div>
            ) : manual ? (
              <p className="text-sm text-foreground">
                Selección manual · {manual.nombre_completo} · {manual.puesto} · {manual.numero_empleado}
              </p>
            ) : ajeno ? (
              <p className="text-sm font-medium text-foreground">Rostro no registrado en esta obra.</p>
            ) : (
              <p className="text-sm text-muted">Acerca el rostro a la cámara para identificar.</p>
            )}
          </div>
          <div
            className={cn(
              "rounded-2xl border px-4 py-3 text-sm font-semibold",
              dentro
                ? "border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-400/40 dark:bg-emerald-400/10 dark:text-emerald-100"
                : "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-300/40 dark:bg-amber-300/10 dark:text-amber-100",
            )}
          >
            {estadoGps}
            {posicion ? (
              <span className="mt-1 block font-normal">
                {posicion.lat.toFixed(5)}, {posicion.lng.toFixed(5)}
              </span>
            ) : null}
          </div>
          {trabajador ? (
            <p className="text-sm text-foreground">
              {entrada ? `Entrada ${formatoHora(entrada.fecha_hora)}` : "Sin entrada hoy"}
              {salida ? ` · Salida ${formatoHora(salida.fecha_hora)}` : ""}
            </p>
          ) : (
            <p className="text-sm text-muted">Selecciona a quien va a checar.</p>
          )}
          {error ? <p className="text-sm font-medium text-red-700 dark:text-red-200">{error}</p> : null}
          <div className="grid gap-3 sm:grid-cols-2">
            <button
              type="button"
              disabled={!trabajador || Boolean(entrada) || enviando}
              onClick={() => void registrar("ENTRADA")}
              className="min-h-24 rounded-2xl bg-emerald-700 px-4 text-2xl font-semibold text-white disabled:opacity-40"
            >
              {dentro || !obra?.latitud ? "Registrar entrada" : "Entrada fuera de geocerca"}
            </button>
            <button
              type="button"
              disabled={!trabajador || !entrada || Boolean(salida) || enviando}
              onClick={() => void registrar("SALIDA")}
              className="min-h-24 rounded-2xl bg-brand px-4 text-2xl font-semibold text-brand-foreground disabled:opacity-40"
            >
              {dentro || !obra?.latitud ? "Registrar salida" : "Salida fuera de geocerca"}
            </button>
          </div>
          {empresaLista && mode === "fallback" && !isSupabaseConfigured() ? (
            <p className="text-xs text-muted">Kiosco en modo local para {empresa.nombre_comercial}.</p>
          ) : null}
        </section>
      </div>

      {comprobante ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/70 p-6">
          <div className="w-full max-w-md rounded-3xl bg-card px-8 py-8 text-center text-foreground">
            {comprobante.foto ? (
              // La evidencia es un fotograma recién capturado, todavía como data URL.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={comprobante.foto} alt="" className="mx-auto h-28 w-28 rounded-full object-cover" />
            ) : null}
            <p className="mt-4 text-sm font-semibold uppercase tracking-wide text-muted">
              {comprobante.tipo === "ENTRADA" ? "Entrada registrada" : "Salida registrada"}
            </p>
            <p className="mt-2 text-2xl font-semibold">{comprobante.nombre}</p>
            <p className="text-sm text-muted">
              {comprobante.puesto} · {comprobante.numero}
            </p>
            <p className="mt-4 text-5xl font-semibold tabular-nums">{comprobante.hora}</p>
            <p className="mt-1 text-sm text-muted">{comprobante.fecha}</p>
            <p className="mt-4 text-sm font-semibold">
              {comprobante.geocerca === "dentro"
                ? "Dentro de la geocerca"
                : comprobante.geocerca === "fuera"
                  ? "Fuera de la geocerca"
                  : "Obra sin geocerca"}
            </p>
            {comprobante.enCola ? <p className="mt-3 text-sm font-semibold">{AVISO_SIN_RED}</p> : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
