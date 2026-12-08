import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const ADMINISTRATIVAS = ["/asistencia", "/trabajadores", "/obras", "/festivos", "/configuracion"];

function esAdministrativa(ruta: string): boolean {
  if (ruta === "/") return true;
  return ADMINISTRATIVAS.some((base) => ruta === base || ruta.startsWith(`${base}/`));
}

function destinoInterno(valor: string | null): string {
  if (!valor || !valor.startsWith("/") || valor.startsWith("//")) return "/";
  const ruta = valor.split("?")[0] ?? "/";
  return esAdministrativa(ruta) ? ruta : "/";
}

export async function middleware(request: NextRequest) {
  const ruta = request.nextUrl.pathname;
  if (ruta === "/kiosco" || ruta.startsWith("/kiosco/")) return NextResponse.next();

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const { data } = await supabase.auth.getUser();
  const usuario = data.user;

  if (esAdministrativa(ruta) && !usuario) {
    const destino = request.nextUrl.clone();
    destino.pathname = "/login";
    destino.search = "";
    destino.searchParams.set("next", ruta);
    return NextResponse.redirect(destino);
  }

  if (ruta === "/login" && usuario) {
    const destino = request.nextUrl.clone();
    destino.pathname = destinoInterno(request.nextUrl.searchParams.get("next"));
    destino.search = "";
    return NextResponse.redirect(destino);
  }

  return response;
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|icons/|models/|sw.js|manifest.json|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|bin)$).*)",
  ],
};
