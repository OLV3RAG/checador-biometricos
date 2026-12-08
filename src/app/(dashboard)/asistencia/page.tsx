"use client";

import { ChevronLeft, ChevronRight, Download, FileText } from "lucide-react";
import { useCallback, useMemo, useState, type FormEvent } from "react";
import { Aviso, PageHeader } from "@/components/page-header";
import { Modal } from "@/components/modal";
import { StatusBadge } from "@/components/status-badge";
import { useDatos } from "@/context/DataContext";
import { useEmpresa } from "@/context/EmpresaContext";
import { diasLaboralesDeSemana, etiquetaDia, formatoFechaCorta } from "@/lib/dates";
import { exportarRayaSemanal } from "@/lib/excel";
import { descargarRecibos, type ReciboRaya } from "@/lib/pdf-recibo";
import { dinero } from "@/lib/money";
import { calcularNominaSemanal, type EstadoDia } from "@/lib/nomina-engine";
import { botonPrimario, botonSecundario, campoClass } from "@/lib/ui";
import { useSemana } from "@/hooks/use-tiempo";

export default function AsistenciaPage() {
  const { empresa, ready: empresaLista } = useEmpresa();
  const { ready, trabajadores, obras, horarios, festivos, registros, incidencias, guardarIncidencia } =
    useDatos();
  const { ahora, lunes, mover } = useSemana();
  const [obraId, setObraId] = useState("");
  const [incluirInactivos, setIncluirInactivos] = useState(false);
  const [seleccion, setSeleccion] = useState<{ trabajadorId: string; fecha: string } | null>(null);
  const [justificada, setJustificada] = useState(false);
  const [notas, setNotas] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [exportando, setExportando] = useState(false);
  const [generandoPdf, setGenerandoPdf] = useState(false);

  const fechas = useMemo(() => (lunes ? diasLaboralesDeSemana(lunes) : []), [lunes]);
  const sabado = fechas[5] ?? lunes;

  const cuadrilla = useMemo(
    () =>
      trabajadores.filter((trabajador) => {
        if (!incluirInactivos && !trabajador.activo) return false;
        if (obraId && trabajador.obra_id !== obraId) return false;
        return true;
      }),
    [incluirInactivos, obraId, trabajadores],
  );

  const resultados = useMemo(() => {
    if (!lunes || !ahora) return [];
    return calcularNominaSemanal({
      trabajadores: cuadrilla,
      horarios,
      registros,
      festivos,
      incidencias,
      lunes,
      toleranciaMinutos: empresa.tolerancia_minutos,
      retardosPorFalta: empresa.retardos_por_falta,
      pagoSeptimoDia: empresa.pago_septimo_dia,
      ahora,
    });
  }, [ahora, cuadrilla, empresa, festivos, horarios, incidencias, lunes, registros]);

  const diaSeleccionado = useMemo(() => {
    if (!seleccion) return null;
    return resultados
      .find((item) => item.trabajadorId === seleccion.trabajadorId)
      ?.dias.find((dia) => dia.fecha === seleccion.fecha);
  }, [resultados, seleccion]);

  const cerrar = useCallback(() => setSeleccion(null), []);

  function abrir(trabajadorId: string, fecha: string, estado: EstadoDia) {
    if (estado !== "FALTA" && estado !== "RETARDO") return;
    const tipo = estado;
    const existente = incidencias.find(
      (item) => item.trabajador_id === trabajadorId && item.fecha === fecha && item.tipo === tipo,
    );
    const dia = resultados
      .find((item) => item.trabajadorId === trabajadorId)
      ?.dias.find((item) => item.fecha === fecha);
    setJustificada(existente?.justificada ?? dia?.justificada ?? false);
    setNotas(existente?.notas ?? "");
    setError(null);
    setSeleccion({ trabajadorId, fecha });
  }

  async function justificar(evento: FormEvent) {
    evento.preventDefault();
    if (!seleccion || !diaSeleccionado) return;
    if (diaSeleccionado.estado !== "FALTA" && diaSeleccionado.estado !== "RETARDO") return;
    const tipo = diaSeleccionado.estado;
    const existente = incidencias.find(
      (item) =>
        item.trabajador_id === seleccion.trabajadorId &&
        item.fecha === seleccion.fecha &&
        item.tipo === tipo,
    );
    try {
      await guardarIncidencia({
        id: existente?.id ?? crypto.randomUUID(),
        trabajador_id: seleccion.trabajadorId,
        fecha: seleccion.fecha,
        tipo,
        justificada,
        notas: notas.trim() || null,
        created_at: existente?.created_at ?? new Date().toISOString(),
      });
      setSeleccion(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la justificación");
    }
  }

  function armarRecibos(): ReciboRaya[] {
    if (!lunes || !sabado) return [];
    return resultados.flatMap((resultado) => {
      const trabajador = cuadrilla.find((item) => item.id === resultado.trabajadorId);
      if (!trabajador) return [];
      const obra = obras.find((item) => item.id === trabajador.obra_id);
      return [
        {
          empresa,
          trabajador,
          obraNombre: obra?.nombre ?? "Sin obra",
          lunes,
          sabado,
          resultado,
        },
      ];
    });
  }

  async function recibosPdf(soloId?: string) {
    const lista = armarRecibos().filter((recibo) => !soloId || recibo.trabajador.id === soloId);
    if (!lunes || lista.length === 0) return;
    setGenerandoPdf(true);
    setError(null);
    try {
      const archivo = soloId
        ? `recibo-${lista[0]?.trabajador.numero_empleado ?? "trabajador"}-${lunes}.pdf`
        : `recibos-${lunes}.pdf`;
      await descargarRecibos(lista, archivo);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo generar el PDF");
    } finally {
      setGenerandoPdf(false);
    }
  }

  async function exportar() {
    if (!lunes || !sabado) return;
    setExportando(true);
    try {
      await exportarRayaSemanal({
        empresa,
        lunes,
        sabado,
        filas: resultados.flatMap((resultado) => {
          const trabajador = cuadrilla.find((item) => item.id === resultado.trabajadorId);
          if (!trabajador) return [];
          return [
            {
              trabajador,
              obra: obras.find((obra) => obra.id === trabajador.obra_id),
              resultado,
            },
          ];
        }),
      });
    } finally {
      setExportando(false);
    }
  }

  if (!ready || !empresaLista || !lunes || !sabado) {
    return <div className="h-40 animate-pulse rounded-2xl border border-line bg-card" />;
  }

  const trabajadorModal = trabajadores.find((item) => item.id === seleccion?.trabajadorId);

  return (
    <div>
      <PageHeader
        titulo="Asistencia semanal"
        descripcion="Lunes a sábado. Toca una falta o un retardo para justificarlo. La raya usa las reglas de la constructora."
        acciones={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={botonSecundario}
              onClick={() => void recibosPdf()}
              disabled={generandoPdf || resultados.length === 0}
            >
              <FileText className="h-4 w-4" />
              {generandoPdf ? "Generando PDF…" : "Descargar todos los recibos (PDF)"}
            </button>
            <button type="button" className={botonPrimario} onClick={() => void exportar()} disabled={exportando}>
              <Download className="h-4 w-4" />
              {exportando ? "Exportando…" : "Exportar raya"}
            </button>
          </div>
        }
      />
      <Aviso texto={error} />

      <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="flex items-center gap-2">
          <button type="button" className={botonSecundario} onClick={() => mover(-1)} aria-label="Semana anterior">
            <ChevronLeft className="h-4 w-4" />
          </button>
          <p className="min-w-44 text-center text-sm font-semibold text-foreground">
            {formatoFechaCorta(lunes)} – {formatoFechaCorta(sabado)}
          </p>
          <button type="button" className={botonSecundario} onClick={() => mover(1)} aria-label="Semana siguiente">
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
        <label className="text-sm font-medium text-foreground">
          Obra
          <select className={`${campoClass} mt-1`} value={obraId} onChange={(evento) => setObraId(evento.target.value)}>
            <option value="">Todas las obras</option>
            {obras.map((obra) => (
              <option key={obra.id} value={obra.id}>
                {obra.nombre}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 text-sm text-foreground">
          <input
            type="checkbox"
            checked={incluirInactivos}
            onChange={(evento) => setIncluirInactivos(evento.target.checked)}
          />
          Incluir inactivos
        </label>
      </div>

      <div className="overflow-x-auto rounded-2xl border border-line bg-card">
        <table className="w-full min-w-[980px] text-sm">
          <thead>
            <tr className="text-left text-xs uppercase tracking-wide text-muted">
              <th className="px-3 py-3 font-semibold">Trabajador</th>
              {fechas.map((fecha, indice) => (
                <th key={fecha} className="px-2 py-3 font-semibold">
                  {etiquetaDia(indice)}
                  <span className="mt-0.5 block font-normal normal-case">{formatoFechaCorta(fecha)}</span>
                </th>
              ))}
              <th className="px-3 py-3 text-right font-semibold">Neto</th>
            </tr>
          </thead>
          <tbody>
            {resultados.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-muted">
                  No hay trabajadores para este filtro.
                </td>
              </tr>
            ) : null}
            {resultados.map((resultado) => {
              const trabajador = cuadrilla.find((item) => item.id === resultado.trabajadorId);
              if (!trabajador) return null;
              return (
                <tr key={trabajador.id} className="border-t border-line">
                  <td className="px-3 py-3">
                    <p className="font-medium text-foreground">{trabajador.nombre_completo}</p>
                    <p className="text-xs text-muted">
                      {trabajador.numero_empleado} · {trabajador.puesto}
                    </p>
                    <button
                      type="button"
                      className="mt-2 text-xs font-semibold text-brand underline-offset-2 hover:underline disabled:opacity-50"
                      onClick={() => void recibosPdf(trabajador.id)}
                      disabled={generandoPdf}
                    >
                      Recibo PDF
                    </button>
                  </td>
                  {resultado.dias.map((dia) => (
                    <td key={dia.fecha} className="px-2 py-3">
                      <StatusBadge
                        estado={dia.estado}
                        justificada={dia.justificada}
                        onClick={
                          dia.estado === "FALTA" || dia.estado === "RETARDO"
                            ? () => abrir(trabajador.id, dia.fecha, dia.estado)
                            : undefined
                        }
                      />
                    </td>
                  ))}
                  <td className="px-3 py-3 text-right font-medium tabular-nums text-foreground">
                    {dinero(resultado.salarioNetoSemanal)}
                    <span className="mt-0.5 block text-xs font-normal text-muted">
                      est. {dinero(resultado.salarioEstimadoSemanal)}
                    </span>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <Modal
        abierto={Boolean(seleccion && diaSeleccionado)}
        titulo="Justificar incidencia"
        onCerrar={cerrar}
      >
        <form className="grid gap-4" onSubmit={(evento) => void justificar(evento)}>
          <p className="text-sm text-muted">
            {trabajadorModal?.nombre_completo} · {seleccion ? formatoFechaCorta(seleccion.fecha) : ""} ·{" "}
            {diaSeleccionado?.estado === "RETARDO" ? "Retardo" : "Falta"}
            {diaSeleccionado?.minutosRetardo ? ` · ${diaSeleccionado.minutosRetardo} min` : ""}
          </p>
          <label className="flex items-center gap-2 text-sm font-medium text-foreground">
            <input
              type="checkbox"
              checked={justificada}
              onChange={(evento) => setJustificada(evento.target.checked)}
            />
            Justificada. Un retardo justificado no acumula falta.
          </label>
          <label className="text-sm font-medium text-foreground">
            Notas
            <textarea
              className={`${campoClass} mt-1 min-h-24`}
              value={notas}
              onChange={(evento) => setNotas(evento.target.value)}
            />
          </label>
          <div className="flex justify-end gap-2">
            <button type="button" className={botonSecundario} onClick={cerrar}>
              Cancelar
            </button>
            <button type="submit" className={botonPrimario}>
              Guardar
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
