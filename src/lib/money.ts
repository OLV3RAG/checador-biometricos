const formato = new Intl.NumberFormat("es-MX", {
  style: "currency",
  currency: "MXN",
  maximumFractionDigits: 2,
});

export function dinero(valor: number): string {
  return formato.format(Number.isFinite(valor) ? valor : 0);
}
