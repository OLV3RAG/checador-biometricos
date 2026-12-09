"use client";

import { Camera, Plus, ScanFace } from "lucide-react";
import { useMemo, useRef, useState, type FormEvent } from "react";
import { Avatar } from "@/components/avatar";
import { Camara, type CamaraHandle } from "@/components/camara";
import { Aviso, PageHeader } from "@/components/page-header";
import { Modal } from "@/components/modal";
import { useDatos } from "@/context/DataContext";
import { useMotorBiometrico, useSeguimientoRostro } from "@/hooks/use-biometria";
import type { Trabajador } from "@/types/database";
import { descriptorValido, type RostroLeido } from "@/lib/biometria";
import { horaVisible } from "@/lib/dates";
import { PUESTOS } from "@/lib/data/types";
import { botonPrimario, botonSecundario, campoClass, cn } from "@/lib/ui";
import { dinero } from "@/lib/money";

interface Formulario {
  id: string;
  numero_empleado: string;
  nombre_completo: string;
  puesto: string;
  salario_diario: string;
  infonavit_semanal: string;
  prestamo_semanal: string;
  obra_id: string;
  horario_id: string;
  foto_url: string | null;
  activo: boolean;
  created_at: string;
  descriptor_facial: number[] | null;
}

function selloRostro(descriptor: number[] | null) {
  const activo = descriptorValido(descriptor);
  return (
    <span
      className={cn(
        "shrink-0 rounded-full px-2 py-1 text-xs font-semibold",
        activo
          ? "bg-emerald-100 text-emerald-950 dark:bg-emerald-400/15 dark:text-emerald-100"
          : "bg-zinc-200 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-100",
      )}
    >
      {activo ? "Biometría activa" : "Sin rostro"}
    </span>
  );
}

function vacio(obraId: string, horarioId: string): Formulario {
  return {
    id: crypto.randomUUID(),
    numero_empleado: "",
    nombre_completo: "",
    puesto: "Albañil",
    salario_diario: "",
    infonavit_semanal: "0",
    prestamo_semanal: "0",
    obra_id: obraId,
    horario_id: horarioId,
    foto_url: null,
    activo: true,
    created_at: new Date().toISOString(),
    descriptor_facial: null,
  };
}

export default function TrabajadoresPage() {
  const { ready, trabajadores, obras, horarios, guardarTrabajador } = useDatos();
  const [busqueda, setBusqueda] = useState("");
  const [form, setForm] = useState<Formulario | null>(null);
  const [formularioListo, setFormularioListo] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [camaraAbierta, setCamaraAbierta] = useState(false);
  const [rostroAbierto, setRostroAbierto] = useState(false);
  const [avisoRostro, setAvisoRostro] = useState<string | null>(null);
  const [capturandoRostro, setCapturandoRostro] = useState(false);
  const [rostroVisible, setRostroVisible] = useState(false);
  const camaraRef = useRef<CamaraHandle>(null);
  const camaraRostroRef = useRef<CamaraHandle>(null);
  const ultimoRostro = useRef<RostroLeido | null>(null);
  const motor = useMotorBiometrico(rostroAbierto);
  const obraInicial = obras.find((obra) => obra.activa)?.id ?? obras[0]?.id ?? "";
  const horarioInicial = horarios[0]?.id ?? "";

  if (ready && !formularioListo && obraInicial && horarioInicial) {
    setFormularioListo(true);
    setForm(vacio(obraInicial, horarioInicial));
  }

  useSeguimientoRostro(
    rostroAbierto && motor.estado === "listo",
    () => camaraRostroRef.current?.video() ?? null,
    () => camaraRostroRef.current?.lienzo() ?? null,
    (rostro) => {
      ultimoRostro.current = rostro;
      setRostroVisible((actual) => (actual === Boolean(rostro) ? actual : Boolean(rostro)));
    },
  );

  const lista = useMemo(() => {
    const consulta = busqueda.trim().toLowerCase();
    return trabajadores.filter((trabajador) => {
      if (!consulta) return true;
      return (
        trabajador.nombre_completo.toLowerCase().includes(consulta) ||
        trabajador.numero_empleado.includes(consulta) ||
        trabajador.puesto.toLowerCase().includes(consulta)
      );
    });
  }, [busqueda, trabajadores]);

  function editar(trabajador: Trabajador) {
    setError(null);
    setForm({
      id: trabajador.id,
      numero_empleado: trabajador.numero_empleado,
      nombre_completo: trabajador.nombre_completo,
      puesto: trabajador.puesto,
      salario_diario: String(trabajador.salario_diario),
      infonavit_semanal: String(trabajador.infonavit_semanal),
      prestamo_semanal: String(trabajador.prestamo_semanal),
      obra_id: trabajador.obra_id,
      horario_id: trabajador.horario_id,
      foto_url: trabajador.foto_url,
      activo: trabajador.activo,
      created_at: trabajador.created_at,
      descriptor_facial: trabajador.descriptor_facial,
    });
  }

  function nuevo() {
    const obraId = obras.find((obra) => obra.activa)?.id ?? "";
    const horarioId = horarios[0]?.id ?? "";
    setError(null);
    setForm(vacio(obraId, horarioId));
  }

  function aTrabajador(origen: Formulario): Trabajador | string {
    const salario = Number(origen.salario_diario);
    if (!origen.numero_empleado.trim() || !origen.nombre_completo.trim()) {
      return "El número y el nombre son obligatorios.";
    }
    if (!origen.obra_id || !origen.horario_id) return "Asigna una obra y un horario.";
    const infonavit = Number(origen.infonavit_semanal);
    const prestamo = Number(origen.prestamo_semanal);
    if (!Number.isFinite(salario) || salario < 0) {
      return "El salario diario debe ser un número mayor o igual a cero.";
    }
    if (!Number.isFinite(infonavit) || infonavit < 0 || !Number.isFinite(prestamo) || prestamo < 0) {
      return "Infonavit y préstamo semanal deben ser montos mayores o iguales a cero.";
    }
    return {
      id: origen.id,
      numero_empleado: origen.numero_empleado.trim(),
      nombre_completo: origen.nombre_completo.trim(),
      puesto: origen.puesto.trim() || "Albañil",
      salario_diario: salario,
      infonavit_semanal: infonavit,
      prestamo_semanal: prestamo,
      obra_id: origen.obra_id,
      horario_id: origen.horario_id,
      descriptor_facial: origen.descriptor_facial,
      foto_url: origen.foto_url,
      activo: origen.activo,
      created_at: origen.created_at,
    };
  }

  async function guardar(evento: FormEvent) {
    evento.preventDefault();
    if (!form) return;
    const trabajador = aTrabajador(form);
    if (typeof trabajador === "string") {
      setError(trabajador);
      return;
    }
    setGuardando(true);
    setError(null);
    try {
      const guardado = await guardarTrabajador(trabajador);
      setForm({ ...form, foto_url: guardado.foto_url, descriptor_facial: guardado.descriptor_facial });
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar");
    } finally {
      setGuardando(false);
    }
  }

  async function capturarRostro() {
    if (!form) return;
    const rostro = ultimoRostro.current;
    const foto = camaraRostroRef.current?.capturar() ?? null;
    if (!rostro || !descriptorValido(rostro.descriptor) || !foto) {
      setAvisoRostro("No se detecta un rostro. Mira de frente a la cámara.");
      return;
    }
    const siguiente = { ...form, descriptor_facial: rostro.descriptor, foto_url: foto };
    setForm(siguiente);
    const trabajador = aTrabajador(siguiente);
    if (typeof trabajador === "string") {
      setError(null);
      setAvisoRostro("Rostro capturado. Completa los datos y guarda al trabajador.");
      setRostroAbierto(false);
      return;
    }
    setCapturandoRostro(true);
    setAvisoRostro(null);
    try {
      const guardado = await guardarTrabajador(trabajador);
      setForm({ ...siguiente, foto_url: guardado.foto_url, descriptor_facial: guardado.descriptor_facial });
      setRostroAbierto(false);
    } catch (err) {
      setAvisoRostro(err instanceof Error ? err.message : "No se pudo guardar el rostro");
    } finally {
      setCapturandoRostro(false);
    }
  }

  if (!ready) return <div className="h-40 animate-pulse rounded-2xl border border-line bg-card" />;

  return (
    <div>
      <PageHeader
        titulo="Trabajadores"
        descripcion="Alta de cuadrilla, salario diario, frente de obra y rostro biométrico."
        acciones={
          <button type="button" className={botonPrimario} onClick={nuevo} disabled={obras.length === 0}>
            <Plus className="h-4 w-4" />
            Nuevo
          </button>
        }
      />
      <Aviso texto={error} />
      {obras.length === 0 || horarios.length === 0 ? (
        <p className="rounded-2xl border border-line bg-card p-4 text-sm text-muted">
          Registra al menos una obra antes de dar de alta trabajadores.
        </p>
      ) : (
        <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <section className="overflow-hidden rounded-2xl border border-line bg-card">
            <div className="border-b border-line p-3">
              <input
                className={campoClass}
                placeholder="Buscar por nombre, número o puesto"
                value={busqueda}
                onChange={(evento) => setBusqueda(evento.target.value)}
              />
            </div>
            <ul>
              {lista.map((trabajador) => {
                const obra = obras.find((item) => item.id === trabajador.obra_id);
                const activo = form?.id === trabajador.id;
                return (
                  <li key={trabajador.id} className="border-b border-line last:border-b-0">
                    <button
                      type="button"
                      onClick={() => editar(trabajador)}
                      className={`flex w-full items-center gap-3 px-4 py-3 text-left ${activo ? "bg-brand-soft" : "hover:bg-brand-soft/60"}`}
                    >
                      <Avatar nombre={trabajador.nombre_completo} foto={trabajador.foto_url} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium text-foreground">
                          {trabajador.nombre_completo}
                        </span>
                        <span className="block truncate text-xs text-muted">
                          {trabajador.numero_empleado} · {trabajador.puesto} · {obra?.nombre ?? "Sin obra"}
                        </span>
                      </span>
                      {selloRostro(trabajador.descriptor_facial)}
                      <span className="text-sm font-medium tabular-nums text-foreground">
                        {dinero(trabajador.salario_diario)}
                      </span>
                      {!trabajador.activo ? (
                        <span className="rounded-full bg-zinc-200 px-2 py-1 text-xs font-semibold text-zinc-800 dark:bg-zinc-700 dark:text-zinc-100">
                          Inactivo
                        </span>
                      ) : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>

          {form ? (
            <form className="grid content-start gap-4 rounded-2xl border border-line bg-card p-4" onSubmit={(evento) => void guardar(evento)}>
              <div className="flex flex-wrap items-center gap-3">
                <Avatar nombre={form.nombre_completo || "Nuevo"} foto={form.foto_url} className="h-16 w-16" />
                {selloRostro(form.descriptor_facial)}
                <button type="button" className={botonSecundario} onClick={() => setCamaraAbierta(true)}>
                  <Camera className="h-4 w-4" />
                  Tomar foto
                </button>
                <button
                  type="button"
                  className={botonPrimario}
                  onClick={() => {
                    setAvisoRostro(null);
                    setRostroVisible(false);
                    ultimoRostro.current = null;
                    setRostroAbierto(true);
                  }}
                >
                  <ScanFace className="h-4 w-4" />
                  Registrar rostro biométrico
                </button>
              </div>
              <label className="text-sm font-medium text-foreground">
                Número de empleado
                <input className={`${campoClass} mt-1`} value={form.numero_empleado} onChange={(evento) => setForm({ ...form, numero_empleado: evento.target.value })} required />
              </label>
              <label className="text-sm font-medium text-foreground">
                Nombre completo
                <input className={`${campoClass} mt-1`} value={form.nombre_completo} onChange={(evento) => setForm({ ...form, nombre_completo: evento.target.value })} required />
              </label>
              <label className="text-sm font-medium text-foreground">
                Puesto
                <input className={`${campoClass} mt-1`} list="puestos" value={form.puesto} onChange={(evento) => setForm({ ...form, puesto: evento.target.value })} />
                <datalist id="puestos">
                  {PUESTOS.map((puesto) => (
                    <option key={puesto} value={puesto} />
                  ))}
                </datalist>
              </label>
              <label className="text-sm font-medium text-foreground">
                Salario diario
                <input className={`${campoClass} mt-1`} inputMode="decimal" value={form.salario_diario} onChange={(evento) => setForm({ ...form, salario_diario: evento.target.value })} required />
              </label>
              <label className="text-sm font-medium text-foreground">
                Infonavit fijo semanal
                <input className={`${campoClass} mt-1`} inputMode="decimal" value={form.infonavit_semanal} onChange={(evento) => setForm({ ...form, infonavit_semanal: evento.target.value })} />
              </label>
              <label className="text-sm font-medium text-foreground">
                Préstamo fijo semanal
                <input className={`${campoClass} mt-1`} inputMode="decimal" value={form.prestamo_semanal} onChange={(evento) => setForm({ ...form, prestamo_semanal: evento.target.value })} />
              </label>
              <label className="text-sm font-medium text-foreground">
                Obra
                <select className={`${campoClass} mt-1`} value={form.obra_id} onChange={(evento) => setForm({ ...form, obra_id: evento.target.value })}>
                  {obras.map((obra) => (
                    <option key={obra.id} value={obra.id}>
                      {obra.nombre}
                      {obra.activa ? "" : " (inactiva)"}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-sm font-medium text-foreground">
                Horario
                <select className={`${campoClass} mt-1`} value={form.horario_id} onChange={(evento) => setForm({ ...form, horario_id: evento.target.value })}>
                  {horarios.map((horario) => (
                    <option key={horario.id} value={horario.id}>
                      {horario.nombre} · {horaVisible(horario.hora_entrada)} a {horaVisible(horario.hora_salida)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex items-center gap-2 text-sm font-medium text-foreground">
                <input type="checkbox" checked={form.activo} onChange={(evento) => setForm({ ...form, activo: evento.target.checked })} />
                Activo en cuadrilla
              </label>
              <button type="submit" className={botonPrimario} disabled={guardando}>
                {guardando ? "Guardando…" : "Guardar trabajador"}
              </button>
            </form>
          ) : null}
        </div>
      )}

      <Modal
        abierto={rostroAbierto}
        titulo="Registrar rostro biométrico"
        onCerrar={() => {
          if (!capturandoRostro) setRostroAbierto(false);
        }}
      >
        <div className="relative">
          <Camara ref={camaraRostroRef} activa={rostroAbierto} espejo />
          {motor.estado === "cargando" ? (
            <div className="absolute inset-0 grid place-items-center rounded-2xl bg-black/70 px-4 text-center text-base font-semibold text-white">
              Cargando motor biométrico...
            </div>
          ) : null}
        </div>
        <p className="mt-3 text-sm text-muted">
          {motor.estado === "error"
            ? `No se pudo cargar el motor biométrico. ${motor.detalle ?? ""}`
            : rostroVisible
              ? "Rostro detectado. Captura cuando la cara quede dentro del recuadro."
              : "Mira de frente a la cámara, con buena luz."}
        </p>
        {avisoRostro ? <p className="mt-2 text-sm font-medium text-foreground">{avisoRostro}</p> : null}
        <div className="mt-4 flex justify-end gap-2">
          {motor.estado === "error" ? (
            <button type="button" className={botonSecundario} onClick={motor.reintentar}>
              Reintentar
            </button>
          ) : null}
          <button type="button" className={botonSecundario} onClick={() => setRostroAbierto(false)} disabled={capturandoRostro}>
            Cerrar
          </button>
          <button
            type="button"
            className={botonPrimario}
            disabled={capturandoRostro || motor.estado !== "listo" || !rostroVisible}
            onClick={() => void capturarRostro()}
          >
            {capturandoRostro ? "Guardando rostro…" : "Capturar rostro"}
          </button>
        </div>
      </Modal>

      <Modal abierto={camaraAbierta} titulo="Foto de perfil" onCerrar={() => setCamaraAbierta(false)}>
        <Camara ref={camaraRef} activa={camaraAbierta} />
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className={botonSecundario} onClick={() => setCamaraAbierta(false)}>
            Cerrar
          </button>
          <button
            type="button"
            className={botonPrimario}
            onClick={() => {
              const foto = camaraRef.current?.capturar() ?? null;
              if (!foto || !form) return;
              setForm({ ...form, foto_url: foto });
              setCamaraAbierta(false);
            }}
          >
            Usar esta foto
          </button>
        </div>
      </Modal>
    </div>
  );
}
