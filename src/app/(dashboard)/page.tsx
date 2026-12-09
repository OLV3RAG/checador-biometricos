"use client";

import { useMemo } from "react";
import { Cargando, Metrica, PageHeader } from "@/components/page-header";
import { StatusBadge } from "@/components/status-badge";
import { useEmpresa } from "@/context/EmpresaContext";
import { useDatos } from "@/context/DataContext";
import { fechaMX } from "@/lib/dates";
import { dinero } from "@/lib/money";
import { calcularNominaSemanal } from "@/lib/nomina-engine";
import { useSemana } from "@/hooks/use-tiempo";

export default function DashboardPage() {
  const { empresa, ready: empresaLista } = useEmpresa();
  const { ready, trabajadores, obras, horarios, festivos, registros, incidencias, ajustes } = useDatos();
  const { ahora, lunes } = useSemana();

  const activos = useMemo(
    () =>
      trabajadores.filter((trabajador) => {
        if (!trabajador.activo) return false;
        return obras.find((obra) => obra.id === trabajador.obra_id)?.activa ?? false;
      }),
    [obras, trabajadores],
  );

  const resultados = useMemo(() => {
    if (!lunes || !ahora) return [];
    return calcularNominaSemanal({
      trabajadores: activos,
      horarios,
      registros,
      festivos,
      incidencias,
      lunes,
      toleranciaMinutos: empresa.tolerancia_minutos,
      retardosPorFalta: empresa.retardos_por_falta,
      pagoSeptimoDia: empresa.pago_septimo_dia,
      factorHoraExtraDoble: empresa.factor_hora_extra_doble,
      factorHoraExtraTriple: empresa.factor_hora_extra_triple,
      ajustes,
      ahora,
    });
  }, [activos, ahora, ajustes, empresa, festivos, horarios, incidencias, lunes, registros]);

  if (!ready || !empresaLista || !ahora || !lunes) return <Cargando />;

  const hoy = fechaMX(ahora);
  const estados = resultados.map((resultado) => resultado.dias.find((dia) => dia.fecha === hoy));
  const asistencias = estados.filter(
    (dia) => dia?.estado === "ASISTENCIA" || dia?.estado === "FESTIVO_TRABAJADO",
  ).length;
  const retardos = estados.filter((dia) => dia?.estado === "RETARDO").length;
  const faltas = estados.filter((dia) => dia?.estado === "FALTA").length;
  const pendientes = estados.filter((dia) => dia?.estado === "PENDIENTE").length;
  const estimado = resultados.reduce((suma, item) => suma + item.salarioEstimadoSemanal, 0);
  const devengado = resultados.reduce((suma, item) => suma + item.salarioNetoSemanal, 0);

  return (
    <div>
      <PageHeader
        titulo="Resumen del día"
        descripcion="Cuadrilla activa, incidencias de hoy y costo estimado de la raya semanal."
      />
      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Metrica etiqueta="Activos en obra" valor={String(activos.length)} detalle="Con frente activo" />
        <Metrica etiqueta="Asistencias de hoy" valor={String(asistencias)} />
        <Metrica etiqueta="Retardos" valor={String(retardos)} detalle={`Tolerancia ${empresa.tolerancia_minutos} min`} />
        <Metrica etiqueta="Faltas" valor={String(faltas)} detalle={pendientes > 0 ? `${pendientes} pendientes de checar` : "Día cerrado o checado"} />
        <Metrica etiqueta="Raya semanal estimada" valor={dinero(estimado)} detalle={`Devengado ${dinero(devengado)}`} />
      </section>

      <section className="mt-8 overflow-hidden rounded-2xl border border-line bg-card">
        <header className="border-b border-line px-4 py-3">
          <h2 className="text-sm font-semibold text-foreground">Cuadrilla de hoy</h2>
        </header>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-wide text-muted">
                <th className="px-4 py-3 font-semibold">Trabajador</th>
                <th className="px-4 py-3 font-semibold">Obra</th>
                <th className="px-4 py-3 font-semibold">Hoy</th>
                <th className="px-4 py-3 text-right font-semibold">Estimado semanal</th>
              </tr>
            </thead>
            <tbody>
              {resultados.map((resultado) => {
                const trabajador = activos.find((item) => item.id === resultado.trabajadorId);
                const obra = obras.find((item) => item.id === trabajador?.obra_id);
                const dia = resultado.dias.find((item) => item.fecha === hoy);
                if (!trabajador || !dia) return null;
                return (
                  <tr key={trabajador.id} className="border-t border-line">
                    <td className="px-4 py-3">
                      <p className="font-medium text-foreground">{trabajador.nombre_completo}</p>
                      <p className="text-xs text-muted">
                        {trabajador.numero_empleado} · {trabajador.puesto}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-foreground">{obra?.nombre ?? "Sin obra"}</td>
                    <td className="px-4 py-3">
                      <StatusBadge estado={dia.estado} justificada={dia.justificada} />
                    </td>
                    <td className="px-4 py-3 text-right font-medium tabular-nums text-foreground">
                      {dinero(resultado.salarioEstimadoSemanal)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
