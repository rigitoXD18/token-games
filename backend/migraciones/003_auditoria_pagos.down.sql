-- TOKEN GAMES
-- Migración 003: auditoría de cambios manuales de pago (revertir)
--
-- Elimina solo la tabla creada en 003_auditoria_pagos.up.sql.
-- El historial de cambios manuales de pago se pierde; los pedidos no cambian.
--
-- Ejecutar con: node migrar.js down 003_auditoria_pagos --bd token_local

BEGIN;

DROP TABLE IF EXISTS public.auditoria_pagos;

COMMIT;
