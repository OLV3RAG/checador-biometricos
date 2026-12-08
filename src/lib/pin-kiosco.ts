export const PIN_KIOSCO_INICIAL = "1234";
export const CLAVE_SESION_KIOSCO = "checador.kiosco.pin";

export function pinKioscoValido(valor: string): boolean {
  return /^\d{4}$|^\d{6}$/.test(valor);
}

export function pinKioscoDe(valor: string | null | undefined): string {
  return valor && pinKioscoValido(valor) ? valor : PIN_KIOSCO_INICIAL;
}
