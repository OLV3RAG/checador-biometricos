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
import { avanzarVida, crearEstadoVida, VIGENCIA_VIDA_MS } from "@/lib/liveness";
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
  const [progresoVida, setProgresoVida] = useState(0);
  const [vidaHasta, setVidaHasta] = useState<number | null>(null);
  const vigente = useRef(0);
  const vidaRef = useRef(crearEstadoVida());
  const vidaHastaRef = useRef<number | null>(null);
  const personaVida = useRef("");
  const ausenciasRostro = useRef(0);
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

  const vidaVigente = vidaHasta !== null && (ahora === null || ahora.getTime() < vidaHasta);

  function reiniciarVida() {
    vidaRef.current = crearEstadoVida();
    personaVida.current = "";
    vidaHastaRef.current = null;
    setProgresoVida((actual) => (actual === 0 ? actual : 0));
    setVidaHasta((actual) => (actual === null ? actual : null));
  }

  useSeguimientoRostro(
    motor.estado === "listo",
    () => camaraRef.current?.video() ?? null,
    () => camaraRef.current?.lienzo() ?? null,
    (rostro: RostroLeido | null) => {
      if (!rostro) {
        ausenciasRostro.current += 1;
        if (ausenciasRostro.current >= 3) reiniciarVida();
        if (Date.now() > vigente.current) {
          setCoincidencia((actual) => (actual === null ? actual : null));
          setAjeno((actual) => (actual ? false : actual));
        }
        return;
      }
      ausenciasRostro.current = 0;
      const match = identificarRostro(rostro.descriptor, candidatosRef.current);
      if (!match) {
        vigente.current = 0;
        setCoincidencia((actual) => (actual === null ? actual : null));
        setAjeno(true);
        reiniciarVida();
        return;
      }
      vigente.current = Date.now() + 3000;
      setCoincidencia((actual) => (actual?.id === match.id ? actual : match));
      setAjeno((actual) => (actual ? false : actual));
      if (!empresa.requerir_prueba_vida) return;
      const ahoraMs = Date.now();
      if (vidaHastaRef.current && ahoraMs >= vidaHastaRef.current) {
        vidaHastaRef.current = null;
        setVidaHasta(null);
        vidaRef.current = crearEstadoVida();
        setProgresoVida(0);
      }
      if (vidaHastaRef.current && ahoraMs < vidaHastaRef.current && personaVida.current === match.id) return;
      if (personaVida.current !== match.id) {
        personaVida.current = match.id;
        vidaRef.current = crearEstadoVida();
        vidaHastaRef.current = null;
        setVidaHasta(null);
        setProgresoVida(0);
      }
      const siguiente = avanzarVida(vidaRef.current, rostro.puntos, ahoraMs);
      vidaRef.current = siguiente;
      setProgresoVida((actual) => (actual === siguiente.progreso ? actual : siguiente.progreso));
      if (!siguiente.superada) return;
      const hasta = ahoraMs + VIGENCIA_VIDA_MS;
      vidaHastaRef.current = hasta;
      setVidaHasta(hasta);
      setProgresoVida(1);
    },
    empresa.requerir_prueba_vida && coincidencia !== null && !vidaVigente ? 140 : 400,
  );

  const hoy = ahora ? fechaMX(ahora) : null;
  const registrosVisibles = useMemo(() => {
    const ids = new Set(registros.map((item) => item.id));
    return [...registros, ...cola.locales.filter((item) => !ids.has(item.id))];
  }, [cola.locales, registros]);
  const trabajador =
    trabajadores.find((item) => item.id === coincidencia?.id && item.activo && item.obra_id === obraId) ?? null;
  const delDia =
    hoy && trabajador
      ? registrosVisibles.filter(
          (registro) =>
            registro.trabajador_id === trabajador.id && fechaDeInstante(registro.fecha_hora) === hoy,
        )
      : [];
  const entrada = delDia.find((registro) => registro.tipo === "ENTRADA");
  const salida = delDia.find((registro) => registro.tipo === "SALIDA");
  const ultimaChecada = delDia.reduce<string>((reciente, registro) =>
    registro.fecha_hora > reciente ? registro.fecha_hora : reciente,
  "");
  const bloqueado =
    ahora !== null &&
    ultimaChecada !== "" &&
    ahora.getTime() - new Date(ultimaChecada).getTime() < 2 * 60 * 1000;
  const vidaLista = !empresa.requerir_prueba_vida || vidaVigente;
  const puedeEntrada = Boolean(trabajador) && vidaLista && !entrada && !bloqueado && !enviando;
  const puedeSalida = Boolean(trabajador) && vidaLista && Boolean(entrada) && !salida && !bloqueado && !enviando;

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
    if (tipo === "ENTRADA" && !puedeEntrada) return;
    if (tipo === "SALIDA" && !puedeSalida) return;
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
      setCoincidencia(null);
      vigente.current = 0;
      reiniciarVida();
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

  const textoEntrada = entrada
    ? "Entrada ya registrada"
    : bloqueado
      ? "Espera 2 minutos"
      : dentro || !obra?.latitud
        ? "Registrar entrada"
        : "Entrada fuera de geocerca";
  const textoSalida = salida
    ? "Salida ya registrada"
    : bloqueado
      ? "Espera 2 minutos"
      : dentro || !obra?.latitud
        ? "Registrar salida"
        : "Salida fuera de geocerca";

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-background">
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-3 py-2 md:px-6 md:py-4">
        <Marca detalle={obra?.nombre ?? "Kiosco de obra"} />
        <div className="text-right">
          <p
            className={cn(
              "text-[11px] font-semibold md:mb-1 md:text-xs",
              cola.enLinea ? "text-emerald-700 dark:text-emerald-200" : "text-amber-800 dark:text-amber-100",
            )}
          >
            {cola.enLinea ? "En línea" : "Sin conexión"}
            {" · "}
            {cola.pendientes} {cola.pendientes === 1 ? "pendiente" : "pendientes"}
          </p>
          <p className="text-3xl font-semibold tabular-nums text-foreground md:text-6xl">
            {ahora ? formatoReloj(ahora) : "--:--:--"}
          </p>
          <p className="hidden text-sm text-muted md:block">{ahora ? formatoFechaLarga(ahora) : ""}</p>
        </div>
      </header>
      {cola.avisoCola ? (
        <p className="shrink-0 border-b border-amber-300 bg-amber-50 px-3 py-1.5 text-sm font-semibold text-amber-950 dark:border-amber-300/40 dark:bg-amber-300/10 dark:text-amber-100">
          {cola.avisoCola}
        </p>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden px-3 pt-2 md:gap-3 md:px-6 md:pt-4">
        <label className="shrink-0 text-sm font-semibold text-foreground">
          Obra
          <select
            className={`${campoClass} mt-1 min-h-11 text-base md:min-h-14`}
            value={obraId}
            onChange={(evento) => {
              setObraElegida(evento.target.value);
              setCoincidencia(null);
              vigente.current = 0;
              setAjeno(false);
              reiniciarVida();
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
        <div className="relative min-h-0">
          <Camara
            ref={camaraRef}
            activa
            espejo
            claseVideo="h-[38vh] max-h-[38vh] w-full object-cover md:h-[42vh] md:max-h-[42vh] lg:aspect-[4/3] lg:h-auto lg:max-h-[46vh]"
          />
          {empresa.requerir_prueba_vida && trabajador && !vidaVigente ? (
            <div className="absolute inset-x-3 bottom-3 rounded-xl bg-black/70 px-3 py-2 text-white">
              <p className="text-sm font-semibold">Parpadea o gira levemente la cabeza para confirmar</p>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-white/25" aria-hidden="true">
                <div className="h-full rounded-full bg-emerald-400" style={{ width: `${Math.round(progresoVida * 100)}%` }} />
              </div>
            </div>
          ) : null}
          {empresa.requerir_prueba_vida && vidaVigente ? (
            <p className="absolute inset-x-3 bottom-3 rounded-xl bg-emerald-700/90 px-3 py-2 text-sm font-semibold text-white">
              Prueba de vida confirmada
            </p>
          ) : null}
          {motor.estado === "cargando" ? (
            <div className="absolute inset-0 grid place-items-center rounded-2xl bg-black/70 px-4 text-center text-base font-semibold text-white">
              Cargando motor biométrico...
            </div>
          ) : null}
          {motor.estado === "error" ? (
            <div className="absolute inset-0 grid content-center justify-items-center gap-3 rounded-2xl bg-black/75 px-4 text-center text-white">
              <p className="text-sm font-semibold">No se pudo cargar el motor biométrico.</p>
              <button type="button" className="min-h-11 rounded-lg bg-white px-4 font-semibold text-black" onClick={motor.reintentar}>
                Reintentar
              </button>
            </div>
          ) : null}
        </div>
        <div aria-live="polite" className="shrink-0 rounded-2xl border border-line bg-card px-3 py-2">
          {trabajador ? (
            <div className="flex items-center gap-3">
              <Avatar nombre={trabajador.nombre_completo} foto={null} className="h-12 w-12" />
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-200">
                  Identificado
                </p>
                <p className="truncate text-lg font-semibold text-foreground">{trabajador.nombre_completo}</p>
                <p className="truncate text-sm text-muted">
                  {trabajador.puesto} · {trabajador.numero_empleado}
                  {entrada ? ` · Entrada ${formatoHora(entrada.fecha_hora)}` : ""}
                  {salida ? ` · Salida ${formatoHora(salida.fecha_hora)}` : ""}
                </p>
              </div>
            </div>
          ) : ajeno ? (
            <p className="text-sm font-medium text-foreground">Rostro no registrado en esta obra.</p>
          ) : (
            <p className="text-sm text-muted">Acerca el rostro a la cámara para identificar.</p>
          )}
        </div>
        <div
          className={cn(
            "shrink-0 rounded-2xl border px-3 py-2 text-sm font-semibold",
            dentro
              ? "border-emerald-300 bg-emerald-50 text-emerald-950 dark:border-emerald-400/40 dark:bg-emerald-400/10 dark:text-emerald-100"
              : "border-amber-300 bg-amber-50 text-amber-950 dark:border-amber-300/40 dark:bg-amber-300/10 dark:text-amber-100",
          )}
        >
          {estadoGps}
          {posicion ? (
            <span className="mt-0.5 block font-normal">
              {posicion.lat.toFixed(5)}, {posicion.lng.toFixed(5)}
            </span>
          ) : null}
          {bloqueado ? <span className="mt-0.5 block font-normal">Espera 2 minutos para otra checada.</span> : null}
        </div>
        {error ? <p className="shrink-0 text-sm font-medium text-red-700 dark:text-red-200">{error}</p> : null}
        {empresaLista && mode === "fallback" && !isSupabaseConfigured() ? (
          <p className="shrink-0 text-xs text-muted">Kiosco en modo local para {empresa.nombre_comercial}.</p>
        ) : null}
      </div>

      <div className="sticky bottom-0 z-30 grid shrink-0 grid-cols-2 gap-2 border-t border-line bg-background px-3 pt-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:gap-3 md:px-6">
        <button
          type="button"
          disabled={!puedeEntrada}
          onClick={() => void registrar("ENTRADA")}
          className="min-h-16 rounded-2xl bg-emerald-700 px-3 text-lg font-semibold text-white disabled:opacity-40 md:min-h-24 md:text-2xl"
        >
          {textoEntrada}
        </button>
        <button
          type="button"
          disabled={!puedeSalida}
          onClick={() => void registrar("SALIDA")}
          className="min-h-16 rounded-2xl bg-brand px-3 text-lg font-semibold text-brand-foreground disabled:opacity-40 md:min-h-24 md:text-2xl"
        >
          {textoSalida}
        </button>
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
