-- TOKEN GAMES
-- Migración 002: caducidad de reservas y seguimiento de pedidos (aplicar)
--
-- Solo agrega una columna NULL y un índice parcial: no modifica datos
-- existentes ni afecta a los INSERT actuales.
--
-- Ejecutar con: node migrar.js up 002_reservas --bd token_local

BEGIN;

-- Motivo de cancelación ('reserva_vencida', 'administrador', …). NULL = sin cancelar
-- o cancelado antes de esta migración.
ALTER TABLE public.pedidos
    ADD COLUMN motivo_cancelacion character varying(40);

-- Búsqueda rápida de reservas web pendientes por antigüedad.
CREATE INDEX idx_pedidos_reservas_pendientes
    ON public.pedidos USING btree (creado_en)
    WHERE estado = 'pendiente' AND estado_pago = 'pendiente';

COMMIT;
