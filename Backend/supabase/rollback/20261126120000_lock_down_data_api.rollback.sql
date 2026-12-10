-- =============================================================================
-- ROLLBACK de 20261126120000_lock_down_data_api.sql — SOLO PARA EMERGENCIAS
-- =============================================================================
-- Restaura el estado anterior (GRANT ALL a anon/authenticated y las políticas de
-- schema_snapshot.sql). ESE ESTADO ES VULNERABLE: vuelve a permitir que un usuario
-- autenticado modifique sus suscripciones, pagos y cuotas vía PostgREST.
-- Úsese solo si el bloqueo rompe algo crítico y mientras se corrige la causa.
-- =============================================================================

begin;

grant all on all tables    in schema public to anon, authenticated;
grant all on all sequences in schema public to anon, authenticated;

alter default privileges for role postgres in schema public grant all on tables    to anon, authenticated;
alter default privileges for role postgres in schema public grant all on sequences to anon, authenticated;
alter default privileges for role postgres in schema public grant all on functions to anon, authenticated;

-- Políticas tal como están en schema_snapshot.sql
drop policy if exists "cualquier autenticado puede leer los estados" on "public"."estados_pedido";
create policy "cualquier autenticado puede leer los estados" on "public"."estados_pedido" FOR SELECT TO "authenticated" USING (true);

drop policy if exists "cualquier autenticado puede leer los planes" on "public"."planes";
create policy "cualquier autenticado puede leer los planes" on "public"."planes" FOR SELECT TO "authenticated" USING (true);

drop policy if exists "usuario ve solo categorias de sus negocios" on "public"."categorias_producto";
create policy "usuario ve solo categorias de sus negocios" on "public"."categorias_producto" USING (("negocio_id" IN ( SELECT "negocios"."id"
   FROM "public"."negocios"
  WHERE ("negocios"."usuario_id" = "auth"."uid"()))));

drop policy if exists "usuario ve solo conversaciones de sus negocios" on "public"."conversaciones";
create policy "usuario ve solo conversaciones de sus negocios" on "public"."conversaciones" USING (("negocio_id" IN ( SELECT "negocios"."id"
   FROM "public"."negocios"
  WHERE ("negocios"."usuario_id" = "auth"."uid"()))));

drop policy if exists "usuario ve solo items de sus pedidos" on "public"."pedido_items";
create policy "usuario ve solo items de sus pedidos" on "public"."pedido_items" USING (("pedido_id" IN ( SELECT "p"."id"
   FROM ("public"."pedidos" "p"
     JOIN "public"."negocios" "n" ON (("n"."id" = "p"."negocio_id")))
  WHERE ("n"."usuario_id" = "auth"."uid"()))));

drop policy if exists "usuario ve solo la configuración de sus negocios" on "public"."configuracion_agente";
create policy "usuario ve solo la configuración de sus negocios" on "public"."configuracion_agente" USING (("negocio_id" IN ( SELECT "negocios"."id"
   FROM "public"."negocios"
  WHERE ("negocios"."usuario_id" = "auth"."uid"()))));

drop policy if exists "usuario ve solo mensajes de sus conversaciones" on "public"."mensajes";
create policy "usuario ve solo mensajes de sus conversaciones" on "public"."mensajes" USING (("conversacion_id" IN ( SELECT "c"."id"
   FROM ("public"."conversaciones" "c"
     JOIN "public"."negocios" "n" ON (("n"."id" = "c"."negocio_id")))
  WHERE ("n"."usuario_id" = "auth"."uid"()))));

drop policy if exists "usuario ve solo pedidos de sus negocios" on "public"."pedidos";
create policy "usuario ve solo pedidos de sus negocios" on "public"."pedidos" USING (("negocio_id" IN ( SELECT "negocios"."id"
   FROM "public"."negocios"
  WHERE ("negocios"."usuario_id" = "auth"."uid"()))));

drop policy if exists "usuario ve solo productos de sus negocios" on "public"."catalogo_productos";
create policy "usuario ve solo productos de sus negocios" on "public"."catalogo_productos" USING (("negocio_id" IN ( SELECT "negocios"."id"
   FROM "public"."negocios"
  WHERE ("negocios"."usuario_id" = "auth"."uid"()))));

drop policy if exists "usuario ve solo su consumo de ia" on "public"."consumo_ia";
create policy "usuario ve solo su consumo de ia" on "public"."consumo_ia" USING (("negocio_id" IN ( SELECT "negocios"."id"
   FROM "public"."negocios"
  WHERE ("negocios"."usuario_id" = "auth"."uid"()))));

drop policy if exists "usuario ve solo su contador de uso" on "public"."contador_uso_periodo";
create policy "usuario ve solo su contador de uso" on "public"."contador_uso_periodo" USING (("negocio_id" IN ( SELECT "negocios"."id"
   FROM "public"."negocios"
  WHERE ("negocios"."usuario_id" = "auth"."uid"()))));

drop policy if exists "usuario ve solo su propio perfil" on "public"."usuarios";
create policy "usuario ve solo su propio perfil" on "public"."usuarios" USING (("id" = "auth"."uid"()));

drop policy if exists "usuario ve solo sus negocios" on "public"."negocios";
create policy "usuario ve solo sus negocios" on "public"."negocios" USING (("usuario_id" = "auth"."uid"()));

drop policy if exists "usuario ve solo sus suscripciones" on "public"."suscripciones";
create policy "usuario ve solo sus suscripciones" on "public"."suscripciones" USING (("negocio_id" IN ( SELECT "negocios"."id"
   FROM "public"."negocios"
  WHERE ("negocios"."usuario_id" = "auth"."uid"()))));

drop policy if exists "usuario ve solo sus transacciones" on "public"."transacciones_pago";
create policy "usuario ve solo sus transacciones" on "public"."transacciones_pago" USING (("suscripcion_id" IN ( SELECT "s"."id"
   FROM ("public"."suscripciones" "s"
     JOIN "public"."negocios" "n" ON (("n"."id" = "s"."negocio_id")))
  WHERE ("n"."usuario_id" = "auth"."uid"()))));

drop policy if exists "usuarios actualizan la conexion whatsapp de su negocio" on "public"."conexiones_whatsapp";
create policy "usuarios actualizan la conexion whatsapp de su negocio" on "public"."conexiones_whatsapp" FOR UPDATE USING (("negocio_id" IN ( SELECT "negocios"."id"
   FROM "public"."negocios"
  WHERE ("negocios"."usuario_id" = "auth"."uid"())))) WITH CHECK (("negocio_id" IN ( SELECT "negocios"."id"
   FROM "public"."negocios"
  WHERE ("negocios"."usuario_id" = "auth"."uid"()))));

drop policy if exists "usuarios crean la conexion whatsapp de su negocio" on "public"."conexiones_whatsapp";
create policy "usuarios crean la conexion whatsapp de su negocio" on "public"."conexiones_whatsapp" FOR INSERT WITH CHECK (("negocio_id" IN ( SELECT "negocios"."id"
   FROM "public"."negocios"
  WHERE ("negocios"."usuario_id" = "auth"."uid"()))));

drop policy if exists "usuarios eliminan la conexion whatsapp de su negocio" on "public"."conexiones_whatsapp";
create policy "usuarios eliminan la conexion whatsapp de su negocio" on "public"."conexiones_whatsapp" FOR DELETE USING (("negocio_id" IN ( SELECT "negocios"."id"
   FROM "public"."negocios"
  WHERE ("negocios"."usuario_id" = "auth"."uid"()))));

drop policy if exists "usuarios ven la conexion whatsapp de su negocio" on "public"."conexiones_whatsapp";
create policy "usuarios ven la conexion whatsapp de su negocio" on "public"."conexiones_whatsapp" FOR SELECT USING (("negocio_id" IN ( SELECT "negocios"."id"
   FROM "public"."negocios"
  WHERE ("negocios"."usuario_id" = "auth"."uid"()))));

commit;
