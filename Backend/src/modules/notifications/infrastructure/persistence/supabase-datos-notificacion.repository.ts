import { Injectable } from '@nestjs/common';
import { SupabaseService } from '../../../../shared/supabase/supabase.service';
import type { DatosNotificacionPort, DetallePago } from '../../application/ports/out/datos-notificacion.port';
import type { PlanResumen } from '../../domain/plan-resumen';

const COLUMNAS_PLAN = 'nombre, precio, duracion_meses, limite_mensajes';

interface PlanRow {
  nombre: string;
  precio: number | string;
  duracion_meses: number | null;
  limite_mensajes: number | null;
}

interface SuscripcionRow {
  fecha_fin: string | null;
  negocios: { usuario_id: string; nombre_negocio: string; deleted_at: string | null } | null;
  planes: PlanRow | null;
}

const aPlanResumen = (row: PlanRow): PlanResumen => ({
  nombre: row.nombre,
  precio: Number(row.precio),
  duracionMeses: row.duracion_meses ?? 1,
  limiteMensajes: row.limite_mensajes,
});

// Solo lectura: los correos nunca escriben en la base de datos.
@Injectable()
export class SupabaseDatosNotificacionRepository implements DatosNotificacionPort {
  constructor(private readonly supabaseService: SupabaseService) {}

  async planesActivos(): Promise<PlanResumen[]> {
    const { data, error } = await this.supabaseService
      .getClient()
      .from('planes')
      .select(COLUMNAS_PLAN)
      .eq('activo', true)
      .order('precio', { ascending: true });

    if (error) {
      throw new Error(error.message);
    }

    return ((data ?? []) as PlanRow[]).map(aPlanResumen);
  }

  async usuarioCreadoEn(usuarioId: string): Promise<Date | null> {
    const { data, error } = await this.supabaseService.getClient().auth.admin.getUserById(usuarioId);

    if (error) {
      throw new Error(error.message);
    }

    return data.user?.created_at ? new Date(data.user.created_at) : null;
  }

  async detallePago(suscripcionId: string): Promise<DetallePago | null> {
    const cliente = this.supabaseService.getClient();
    const { data, error } = await cliente
      .from('suscripciones')
      .select(`fecha_fin, negocios ( usuario_id, nombre_negocio, deleted_at ), planes ( ${COLUMNAS_PLAN} )`)
      .eq('id', suscripcionId)
      .maybeSingle();

    if (error) {
      throw new Error(error.message);
    }

    const fila = data as unknown as SuscripcionRow | null;
    // Negocio eliminado (soft delete) o datos incompletos: no se notifica.
    if (!fila || !fila.negocios || fila.negocios.deleted_at || !fila.planes) {
      return null;
    }

    const { data: usuario, error: errorUsuario } = await cliente.auth.admin.getUserById(fila.negocios.usuario_id);
    if (errorUsuario) {
      throw new Error(errorUsuario.message);
    }

    return {
      correoDueno: usuario.user?.email ?? null,
      nombreNegocio: fila.negocios.nombre_negocio,
      plan: aPlanResumen(fila.planes),
      fechaFin: fila.fecha_fin ? new Date(fila.fecha_fin) : null,
    };
  }
}
