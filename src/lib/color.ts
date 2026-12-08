interface Rgb {
  r: number;
  g: number;
  b: number;
}

export function parseHex(color: string): Rgb | null {
  const limpio = color.trim().replace("#", "");
  const completo =
    limpio.length === 3
      ? limpio
          .split("")
          .map((canal) => canal + canal)
          .join("")
      : limpio;
  if (!/^[0-9a-fA-F]{6}$/.test(completo)) return null;
  return {
    r: Number.parseInt(completo.slice(0, 2), 16),
    g: Number.parseInt(completo.slice(2, 4), 16),
    b: Number.parseInt(completo.slice(4, 6), 16),
  };
}

export function colorTextoSobre(color: string): string {
  const rgb = parseHex(color);
  if (!rgb) return "#ffffff";
  const luminancia = (0.2126 * rgb.r + 0.7152 * rgb.g + 0.0722 * rgb.b) / 255;
  return luminancia > 0.62 ? "#121417" : "#ffffff";
}

export function colorSuave(color: string): string {
  const rgb = parseHex(color);
  if (!rgb) return "rgba(15, 61, 110, 0.14)";
  return `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, 0.14)`;
}

export function aplicarMarca(color: string): void {
  const root = document.documentElement;
  root.style.setProperty("--brand", color);
  root.style.setProperty("--brand-foreground", colorTextoSobre(color));
  root.style.setProperty("--brand-soft", colorSuave(color));
}

export function actualizarFavicon(url: string | null): void {
  if (!url) return;
  let link = document.querySelector<HTMLLinkElement>("link[data-marca='favicon']");
  if (!link) {
    link = document.createElement("link");
    link.rel = "icon";
    link.setAttribute("data-marca", "favicon");
    document.head.appendChild(link);
  }
  link.href = url;
}
