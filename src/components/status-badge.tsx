import { ETIQUETA_ESTADO, type EstadoDia } from "@/lib/nomina-engine";
import { cn } from "@/lib/ui";

const ESTILOS: Record<EstadoDia, string> = {
  ASISTENCIA: "bg-emerald-100 text-emerald-950 dark:bg-emerald-400/15 dark:text-emerald-100",
  RETARDO: "bg-amber-100 text-amber-950 dark:bg-amber-400/15 dark:text-amber-100",
  FALTA: "bg-red-100 text-red-950 dark:bg-red-400/15 dark:text-red-100",
  FESTIVO_TRABAJADO: "bg-violet-100 text-violet-950 dark:bg-violet-400/15 dark:text-violet-100",
  FESTIVO_DESCANSADO: "bg-sky-100 text-sky-950 dark:bg-sky-400/15 dark:text-sky-100",
  INCAPACIDAD: "bg-orange-100 text-orange-950 dark:bg-orange-400/15 dark:text-orange-100",
  PERMISO: "bg-blue-100 text-blue-950 dark:bg-blue-400/15 dark:text-blue-100",
  PENDIENTE: "bg-zinc-200 text-zinc-800 dark:bg-zinc-700 dark:text-zinc-100",
  NO_LABORAL: "bg-transparent text-muted",
};

export function StatusBadge({
  estado,
  justificada = false,
  onClick,
}: {
  estado: EstadoDia;
  justificada?: boolean;
  onClick?: () => void;
}) {
  const texto = justificada && (estado === "FALTA" || estado === "RETARDO")
    ? `${ETIQUETA_ESTADO[estado]} just.`
    : ETIQUETA_ESTADO[estado];
  const clase = cn(
    "inline-flex min-h-8 items-center justify-center rounded-full px-2.5 py-1 text-center text-xs font-semibold leading-tight",
    ESTILOS[estado],
  );

  if (!onClick) return <span className={clase}>{texto}</span>;

  return (
    <button type="button" onClick={onClick} className={cn(clase, "cursor-pointer hover:opacity-80")}>
      {texto}
    </button>
  );
}
