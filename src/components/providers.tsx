"use client";

import type { ReactNode } from "react";
import { DataProvider } from "@/context/DataContext";
import { EmpresaProvider } from "@/context/EmpresaContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { RegistroPwa } from "./registro-pwa";

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <EmpresaProvider>
        <DataProvider>
          <RegistroPwa />
          {children}
        </DataProvider>
      </EmpresaProvider>
    </ThemeProvider>
  );
}
