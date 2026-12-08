"use client";

import { createContext, useContext, type ReactNode } from "react";

interface TemaContexto {
  alternar: () => void;
}

const ThemeContext = createContext<TemaContexto | null>(null);
const CLAVE = "checador.theme";

function alternar() {
  const oscuro = document.documentElement.classList.toggle("dark");
  localStorage.setItem(CLAVE, oscuro ? "dark" : "light");
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  return <ThemeContext.Provider value={{ alternar }}>{children}</ThemeContext.Provider>;
}

export function useTheme(): TemaContexto {
  const contexto = useContext(ThemeContext);
  if (!contexto) throw new Error("useTheme debe usarse dentro de ThemeProvider");
  return contexto;
}
