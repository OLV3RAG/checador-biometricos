import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "@/types/database";
import { requireSupabaseEnv } from "./env";

let navegador: ReturnType<typeof createBrowserClient<Database>> | undefined;

export function createClient() {
  const { url, key } = requireSupabaseEnv();
  return createBrowserClient<Database>(url, key);
}

export function getBrowserClient() {
  navegador ??= createClient();
  return navegador;
}
