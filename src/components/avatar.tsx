import { cn } from "@/lib/ui";

export function Avatar({
  nombre,
  foto,
  className = "h-10 w-10",
}: {
  nombre: string;
  foto: string | null;
  className?: string;
}) {
  if (foto) {
    return (
      // Las fotos de cuadrilla se guardan como data URL o ruta de evidencia.
      // eslint-disable-next-line @next/next/no-img-element
      <img src={foto} alt="" className={cn(className, "rounded-full object-cover")} />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={cn(
        className,
        "grid place-items-center rounded-full bg-brand-soft text-sm font-semibold text-foreground",
      )}
    >
      {nombre.trim().charAt(0).toUpperCase() || "•"}
    </span>
  );
}
