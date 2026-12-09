import { Injectable, BadRequestException, ConflictException } from '@nestjs/common';
import { SupabaseService } from '../../shared/supabase/supabase.service';
import { CreateBusinessDto } from './dto/create-business.dto';
import { NegocioYaExisteError } from './domain/errors/business.errors';

const PG_UNIQUE_VIOLATION = '23505';

@Injectable()
export class BusinessService {
  constructor(private readonly supabaseService: SupabaseService) {}

  async create(usuarioId: string, dto: CreateBusinessDto) {
    const client = this.supabaseService.getClient();
    const { data: existentes, error: checkError } = await client
      .from('negocios')
      .select('id')
      .eq('usuario_id', usuarioId)
      .is('deleted_at', null);

    if (checkError) {
      throw new BadRequestException('No se pudo verificar negocios existentes');
    }

    if (existentes && existentes.length > 0) {
      throw new ConflictException(new NegocioYaExisteError().message);
    }

    const { data, error } = await client
      .from('negocios')
      .insert({
        usuario_id: usuarioId,
        nombre_negocio: dto.nombre_negocio,
        descripcion: dto.descripcion ?? null,
        estado: 'activo',
      })
      .select()
      .single();

    if (error) {
      // 23505: otra petición creó el negocio entre la consulta y el insert (índice uq_negocios_usuario).
      if (error.code === PG_UNIQUE_VIOLATION) {
        throw new ConflictException(new NegocioYaExisteError().message);
      }
      throw new BadRequestException('No se pudo crear el negocio');
    }

    return data;
  }

  async findByUsuario(usuarioId: string) {
    const client = this.supabaseService.getClient();

    const { data, error } = await client
      .from('negocios')
      .select('*')
      .eq('usuario_id', usuarioId)
      .is('deleted_at', null)
      .maybeSingle();

    if (error) {
      throw new BadRequestException('No se pudo obtener el negocio');
    }

    return data;
  }
}