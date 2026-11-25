-- TOKEN GAMES
-- Migración 001: módulo de Combos TOKEN GAMES (revertir)
--
-- Elimina únicamente los objetos creados por 001_combos.up.sql.
-- Se detiene si ya existen ventas con combos, para no perder información de
-- pedidos en silencio. En ese caso, respalda primero pedido_combos.
--
-- Ejecutar con: node migrar.js down 001_combos --bd <nombre_base>

BEGIN;

DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM public.pedido_combos) THEN
        RAISE EXCEPTION
            'Existen pedidos con combos. Respalda pedido_combos antes de revertir la migración 001.';
    END IF;
END
$$;

DROP INDEX IF EXISTS public.idx_pedido_detalles_pedido_combo;

ALTER TABLE public.pedido_detalles
    DROP CONSTRAINT IF EXISTS pedido_detalles_pedido_combo_id_fkey;

ALTER TABLE public.pedido_detalles
    DROP COLUMN IF EXISTS pedido_combo_id;

DROP TABLE IF EXISTS public.pedido_combos;
DROP TABLE IF EXISTS public.combo_productos;
DROP TABLE IF EXISTS public.combos;

COMMIT;
