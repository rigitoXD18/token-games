-- TOKEN GAMES
-- Migración 002: caducidad de reservas y seguimiento de pedidos (revertir)
--
-- Elimina solo los objetos de 002_reservas.up.sql. El motivo de las
-- cancelaciones ya registradas se pierde (el pedido sigue cancelado).
--
-- Ejecutar con: node migrar.js down 002_reservas --bd token_local

BEGIN;

DROP INDEX IF EXISTS public.idx_pedidos_reservas_pendientes;

ALTER TABLE public.pedidos
    DROP COLUMN IF EXISTS motivo_cancelacion;

COMMIT;
