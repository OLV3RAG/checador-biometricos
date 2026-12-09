export type TipoChecada = "ENTRADA" | "SALIDA";
export type OrigenChecada = "KIOSCO" | "MANUAL";
export type TipoIncidencia =
  | "FALTA"
  | "RETARDO"
  | "INCAPACIDAD"
  | "PERMISO_GOCE"
  | "PERMISO_SIN_GOCE";

export interface Database {
  public: {
    Tables: {
      empresa_config: {
        Row: {
          id: string;
          nombre_comercial: string;
          razon_social: string;
          rfc: string;
          logo_url: string | null;
          color_primario: string;
          tolerancia_minutos: number;
          retardos_por_falta: number;
          pago_septimo_dia: boolean;
          pin_kiosco: string;
          requerir_prueba_vida: boolean;
          factor_hora_extra_doble: number;
          factor_hora_extra_triple: number;
          updated_at: string;
        };
        Insert: {
          id?: string;
          nombre_comercial: string;
          razon_social: string;
          rfc: string;
          logo_url?: string | null;
          color_primario?: string;
          tolerancia_minutos?: number;
          retardos_por_falta?: number;
          pago_septimo_dia?: boolean;
          pin_kiosco?: string;
          requerir_prueba_vida?: boolean;
          factor_hora_extra_doble?: number;
          factor_hora_extra_triple?: number;
          updated_at?: string;
        };
        Update: {
          id?: string;
          nombre_comercial?: string;
          razon_social?: string;
          rfc?: string;
          logo_url?: string | null;
          color_primario?: string;
          tolerancia_minutos?: number;
          retardos_por_falta?: number;
          pago_septimo_dia?: boolean;
          pin_kiosco?: string;
          requerir_prueba_vida?: boolean;
          factor_hora_extra_doble?: number;
          factor_hora_extra_triple?: number;
          updated_at?: string;
        };
        Relationships: [];
      };
      obras: {
        Row: {
          id: string;
          nombre: string;
          codigo_obra: string;
          direccion: string;
          latitud: number | null;
          longitud: number | null;
          radio_metros: number;
          activa: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          nombre: string;
          codigo_obra: string;
          direccion?: string;
          latitud?: number | null;
          longitud?: number | null;
          radio_metros?: number;
          activa?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          nombre?: string;
          codigo_obra?: string;
          direccion?: string;
          latitud?: number | null;
          longitud?: number | null;
          radio_metros?: number;
          activa?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      horarios: {
        Row: {
          id: string;
          nombre: string;
          hora_entrada: string;
          hora_salida: string;
          dias_laborales: number[];
        };
        Insert: {
          id?: string;
          nombre: string;
          hora_entrada: string;
          hora_salida: string;
          dias_laborales?: number[];
        };
        Update: {
          id?: string;
          nombre?: string;
          hora_entrada?: string;
          hora_salida?: string;
          dias_laborales?: number[];
        };
        Relationships: [];
      };
      trabajadores: {
        Row: {
          id: string;
          numero_empleado: string;
          nombre_completo: string;
          puesto: string;
          salario_diario: number;
          obra_id: string;
          horario_id: string;
          descriptor_facial: number[] | null;
          foto_url: string | null;
          activo: boolean;
          infonavit_semanal: number;
          prestamo_semanal: number;
          created_at: string;
        };
        Insert: {
          id?: string;
          numero_empleado: string;
          nombre_completo: string;
          puesto: string;
          salario_diario: number;
          obra_id: string;
          horario_id: string;
          descriptor_facial?: number[] | null;
          foto_url?: string | null;
          activo?: boolean;
          infonavit_semanal?: number;
          prestamo_semanal?: number;
          created_at?: string;
        };
        Update: {
          id?: string;
          numero_empleado?: string;
          nombre_completo?: string;
          puesto?: string;
          salario_diario?: number;
          obra_id?: string;
          horario_id?: string;
          descriptor_facial?: number[] | null;
          foto_url?: string | null;
          activo?: boolean;
          infonavit_semanal?: number;
          prestamo_semanal?: number;
          created_at?: string;
        };
        Relationships: [];
      };
      ajustes_nomina_semanal: {
        Row: {
          id: string;
          trabajador_id: string;
          semana_inicio: string;
          horas_extra_dobles: number;
          horas_extra_triples: number;
          bonos_destajo: number;
          deduccion_prestamo: number;
          deduccion_infonavit: number;
          otras_deducciones: number;
          notas: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          trabajador_id: string;
          semana_inicio: string;
          horas_extra_dobles?: number;
          horas_extra_triples?: number;
          bonos_destajo?: number;
          deduccion_prestamo?: number;
          deduccion_infonavit?: number;
          otras_deducciones?: number;
          notas?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          trabajador_id?: string;
          semana_inicio?: string;
          horas_extra_dobles?: number;
          horas_extra_triples?: number;
          bonos_destajo?: number;
          deduccion_prestamo?: number;
          deduccion_infonavit?: number;
          otras_deducciones?: number;
          notas?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
      dias_festivos: {
        Row: {
          id: string;
          fecha: string;
          descripcion: string;
          factor_pago: number;
          aplica_descanso_pagado: boolean;
        };
        Insert: {
          id?: string;
          fecha: string;
          descripcion: string;
          factor_pago?: number;
          aplica_descanso_pagado?: boolean;
        };
        Update: {
          id?: string;
          fecha?: string;
          descripcion?: string;
          factor_pago?: number;
          aplica_descanso_pagado?: boolean;
        };
        Relationships: [];
      };
      registros_checadas: {
        Row: {
          id: string;
          trabajador_id: string;
          obra_id: string;
          tipo: TipoChecada;
          fecha_hora: string;
          latitud: number | null;
          longitud: number | null;
          dentro_geocerca: boolean;
          foto_evidencia_url: string | null;
          origen: OrigenChecada;
          synced: boolean;
        };
        Insert: {
          id?: string;
          trabajador_id: string;
          obra_id: string;
          tipo: TipoChecada;
          fecha_hora?: string;
          latitud?: number | null;
          longitud?: number | null;
          dentro_geocerca?: boolean;
          foto_evidencia_url?: string | null;
          origen: OrigenChecada;
          synced?: boolean;
        };
        Update: {
          id?: string;
          trabajador_id?: string;
          obra_id?: string;
          tipo?: TipoChecada;
          fecha_hora?: string;
          latitud?: number | null;
          longitud?: number | null;
          dentro_geocerca?: boolean;
          foto_evidencia_url?: string | null;
          origen?: OrigenChecada;
          synced?: boolean;
        };
        Relationships: [];
      };
      incidencias: {
        Row: {
          id: string;
          trabajador_id: string;
          fecha: string;
          tipo: TipoIncidencia;
          justificada: boolean;
          notas: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          trabajador_id: string;
          fecha: string;
          tipo: TipoIncidencia;
          justificada?: boolean;
          notas?: string | null;
          created_at?: string;
        };
        Update: {
          id?: string;
          trabajador_id?: string;
          fecha?: string;
          tipo?: TipoIncidencia;
          justificada?: boolean;
          notas?: string | null;
          created_at?: string;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      [_ in never]: never;
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}

type Tablas = Database["public"]["Tables"];

// Alias de tipo, no interface: un interface vacío no puede heredar un acceso indexado
// y el cliente de Supabase exige filas asignables a Record<string, unknown>.

export type EmpresaConfig = Tablas["empresa_config"]["Row"];
export type Obra = Tablas["obras"]["Row"];
export type Horario = Tablas["horarios"]["Row"];
export type Trabajador = Tablas["trabajadores"]["Row"];
export type DiaFestivo = Tablas["dias_festivos"]["Row"];
export type RegistroChecada = Tablas["registros_checadas"]["Row"];
export type Incidencia = Tablas["incidencias"]["Row"];
export type AjusteNominaSemanal = Tablas["ajustes_nomina_semanal"]["Row"];
