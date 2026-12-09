import type { EmpresaConfig, Trabajador } from "@/types/database";
import { etiquetaDia, formatoFechaCorta } from "./dates";
import { dinero } from "./money";
import { ETIQUETA_ESTADO, type ResultadoNominaTrabajador } from "./nomina-engine";

export interface ReciboRaya {
  empresa: EmpresaConfig;
  trabajador: Trabajador;
  obraNombre: string;
  lunes: string;
  sabado: string;
  resultado: ResultadoNominaTrabajador;
}

function rgb(hex: string): [number, number, number] {
  const limpio = hex.trim().replace("#", "");
  if (!/^[0-9a-fA-F]{6}$/.test(limpio)) return [15, 61, 110];
  return [
    Number.parseInt(limpio.slice(0, 2), 16),
    Number.parseInt(limpio.slice(2, 4), 16),
    Number.parseInt(limpio.slice(4, 6), 16),
  ];
}

async function logoJpeg(url: string | null): Promise<string | null> {
  if (!url || typeof document === "undefined") return null;
  try {
    const origen = url.startsWith("data:image/")
      ? url
      : await fetch(url)
          .then(async (respuesta) => {
            if (!respuesta.ok) return null;
            const blob = await respuesta.blob();
            return await new Promise<string | null>((resolve) => {
              const lector = new FileReader();
              lector.onload = () => resolve(String(lector.result));
              lector.onerror = () => resolve(null);
              lector.readAsDataURL(blob);
            });
          })
          .catch(() => null);
    if (!origen) return null;
    const imagen = new Image();
    imagen.crossOrigin = "anonymous";
    imagen.src = origen;
    await imagen.decode();
    const maximo = 256;
    const escala = Math.min(1, maximo / Math.max(imagen.width, imagen.height));
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.max(1, Math.round(imagen.width * escala));
    lienzo.height = Math.max(1, Math.round(imagen.height * escala));
    const contexto = lienzo.getContext("2d");
    if (!contexto) return null;
    contexto.fillStyle = "#ffffff";
    contexto.fillRect(0, 0, lienzo.width, lienzo.height);
    contexto.drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    return lienzo.toDataURL("image/jpeg", 0.86);
  } catch {
    return null;
  }
}

function monto(doc: import("jspdf").jsPDF, etiqueta: string, valor: string, y: number, margen: number, fuerte = false) {
  doc.setFont("helvetica", fuerte ? "bold" : "normal");
  doc.setFontSize(fuerte ? 13 : 11);
  doc.text(etiqueta, margen, y);
  doc.text(valor, 210 - margen, y, { align: "right" });
}

function pintar(
  doc: import("jspdf").jsPDF,
  recibo: ReciboRaya,
  logo: string | null,
) {
  const margen = 16;
  const [rojo, verde, azul] = rgb(recibo.empresa.color_primario);
  doc.setFillColor(rojo, verde, azul);
  doc.rect(0, 0, 210, 10, "F");

  let y = 22;
  if (logo) {
    try {
      doc.addImage(logo, "JPEG", margen, 16, 22, 22);
    } catch {
      /* Un logotipo ilegible no bloquea el recibo. */
    }
  }
  const x = logo ? margen + 28 : margen;
  doc.setTextColor(18, 20, 23);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(recibo.empresa.nombre_comercial, x, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(70, 78, 90);
  doc.text(recibo.empresa.razon_social, x, y + 6);
  doc.text(`RFC ${recibo.empresa.rfc}`, x, y + 11);

  y = 50;
  doc.setTextColor(18, 20, 23);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("Recibo de raya", margen, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(
    `Periodo semanal, lunes a sábado: ${formatoFechaCorta(recibo.lunes)} – ${formatoFechaCorta(recibo.sabado)}`,
    margen,
    y + 7,
  );

  y = 68;
  doc.setDrawColor(213, 219, 227);
  doc.line(margen, y, 210 - margen, y);
  y += 8;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(recibo.trabajador.nombre_completo, margen, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(11);
  doc.text(
    `${recibo.trabajador.numero_empleado} · ${recibo.trabajador.puesto}`,
    margen,
    y + 6,
  );
  doc.text(`Obra: ${recibo.obraNombre}`, margen, y + 12);
  doc.text(`Salario diario: ${dinero(recibo.trabajador.salario_diario)}`, margen, y + 18);

  y += 28;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.text("Día", margen, y);
  doc.text("Estado", margen + 42, y);
  doc.text("Importe", 210 - margen, y, { align: "right" });
  doc.setFont("helvetica", "normal");
  recibo.resultado.dias.forEach((dia, indice) => {
    y += 7;
    const estado = dia.justificada ? `${ETIQUETA_ESTADO[dia.estado]} justificada` : ETIQUETA_ESTADO[dia.estado];
    doc.text(`${etiquetaDia(indice)} ${formatoFechaCorta(dia.fecha)}`, margen, y);
    doc.text(estado, margen + 42, y);
    doc.text(dinero(dia.pago), 210 - margen, y, { align: "right" });
  });

  y += 8;
  doc.line(margen, y, 210 - margen, y);
  y += 7;
  doc.setFont("helvetica", "bold");
  doc.text("Percepciones", margen, y);
  doc.setFont("helvetica", "normal");
  y += 6;
  monto(doc, "Salario base", dinero(recibo.resultado.pagoDias), y, margen);
  y += 6;
  monto(doc, "Séptimo día", dinero(recibo.resultado.septimoDia), y, margen);
  y += 6;
  monto(doc, "Festivos", dinero(recibo.resultado.pagoFestivos), y, margen);
  y += 6;
  monto(doc, "Horas extra", dinero(recibo.resultado.pagoHorasExtra), y, margen);
  y += 6;
  monto(doc, "Bonos/Destajo", dinero(recibo.resultado.bonosDestajo), y, margen);
  y += 8;
  doc.setFont("helvetica", "bold");
  doc.text("Deducciones", margen, y);
  doc.setFont("helvetica", "normal");
  y += 6;
  monto(doc, "Faltas por retardos", dinero(recibo.resultado.descuentoRetardos), y, margen);
  y += 6;
  monto(doc, "Préstamos", dinero(recibo.resultado.deduccionPrestamo), y, margen);
  y += 6;
  monto(doc, "Infonavit", dinero(recibo.resultado.deduccionInfonavit), y, margen);
  y += 6;
  monto(doc, "Otros", dinero(recibo.resultado.otrasDeducciones), y, margen);
  y += 8;
  doc.setDrawColor(rojo, verde, azul);
  doc.setLineWidth(0.4);
  doc.line(margen, y - 4, 210 - margen, y - 4);
  monto(doc, "Total neto a pagar", dinero(recibo.resultado.salarioNetoSemanal), y, margen, true);

  const yFirma = 272;
  doc.setDrawColor(18, 20, 23);
  doc.setLineWidth(0.3);
  doc.line(margen, yFirma, margen + 85, yFirma);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(10);
  doc.setTextColor(18, 20, 23);
  doc.text("Firma de conformidad", margen, yFirma + 6);
  doc.setTextColor(70, 78, 90);
  doc.text(recibo.trabajador.nombre_completo, margen, yFirma + 11);
}

export async function construirRecibos(recibos: ReciboRaya[]) {
  if (recibos.length === 0) throw new Error("No hay recibos para generar");
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const logo = await logoJpeg(recibos[0]?.empresa.logo_url ?? null);
  recibos.forEach((recibo, indice) => {
    if (indice > 0) doc.addPage();
    pintar(doc, recibo, logo);
  });
  return doc;
}

export async function descargarRecibos(recibos: ReciboRaya[], nombreArchivo: string): Promise<void> {
  const doc = await construirRecibos(recibos);
  doc.save(nombreArchivo);
}
