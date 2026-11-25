-- TOKEN GAMES
-- Revisión de SOLO LECTURA de la base de producción antes de aplicar
-- las migraciones 001_combos, 002_reservas y 003_auditoria_pagos.
--
-- No modifica nada: todo corre en una transacción READ ONLY (PostgreSQL
-- rechaza cualquier escritura) y termina con ROLLBACK.
-- No muestra nombres ni teléfonos de clientes: el resultado se puede
-- compartir para revisarlo.
--
-- Ejecutar (con la External Database URL de Render):
--   psql "URL_DE_RENDER" -f backend/migraciones/revisar_antes_de_migrar.sql > revision.txt

\set ON_ERROR_STOP on
\pset footer off
\pset null '—'

SET SESSION CHARACTERISTICS AS TRANSACTION READ ONLY;
BEGIN READ ONLY;

\echo
\echo '=== 0. Conexión ==='
SELECT current_database() AS base,
       split_part(version(), ' ', 2) AS postgres,
       current_setting('transaction_read_only') AS solo_lectura,
       now() AS fecha;

\echo
\echo '=== 1. Tablas que el código necesita (deben existir todas) ==='
SELECT t.tabla,
       CASE WHEN c.oid IS NULL THEN '✖ FALTA' ELSE '✔ existe' END AS estado
FROM (VALUES ('productos'), ('pedidos'), ('pedido_detalles'), ('movimientos_inventario'),
             ('cupones'), ('comprobantes_pago'), ('administradores'), ('sesiones_admin')) AS t(tabla)
LEFT JOIN pg_class c ON c.relname = t.tabla AND c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
ORDER BY t.tabla;

\echo
\echo '=== 2. Columnas existentes que usa el código nuevo (deben existir todas) ==='
SELECT r.tabla, r.columna,
       COALESCE(col.data_type, '✖ FALTA') AS tipo
FROM (VALUES
  ('pedidos','id'), ('pedidos','codigo'), ('pedidos','estado'), ('pedidos','estado_pago'),
  ('pedidos','canal_venta'), ('pedidos','cupon_id'), ('pedidos','subtotal'), ('pedidos','descuento'),
  ('pedidos','total'), ('pedidos','pagado_en'), ('pedidos','creado_en'), ('pedidos','actualizado_en'),
  ('pedidos','cliente_telefono'),
  ('pedido_detalles','pedido_id'), ('pedido_detalles','producto_id'), ('pedido_detalles','cantidad'),
  ('pedido_detalles','precio_unitario'), ('pedido_detalles','subtotal'), ('pedido_detalles','costo_unitario'),
  ('productos','id'), ('productos','precio'), ('productos','costo'), ('productos','stock'), ('productos','activo'),
  ('movimientos_inventario','producto_id'), ('movimientos_inventario','tipo'), ('movimientos_inventario','cantidad'),
  ('movimientos_inventario','stock_anterior'), ('movimientos_inventario','stock_nuevo'),
  ('movimientos_inventario','pedido_id'), ('movimientos_inventario','observacion'),
  ('comprobantes_pago','pedido_id'), ('comprobantes_pago','estado'),
  ('administradores','id'), ('administradores','usuario')
) AS r(tabla, columna)
LEFT JOIN information_schema.columns col
  ON col.table_schema = 'public' AND col.table_name = r.tabla AND col.column_name = r.columna
ORDER BY (col.data_type IS NULL) DESC, r.tabla, r.columna;

\echo
\echo '=== 3. Estado de cada migración (lo normal ahora: «pendiente») ==='
WITH objetos AS (
  SELECT '001_combos' AS migracion, 'tabla combos' AS objeto, to_regclass('public.combos') IS NOT NULL AS existe
  UNION ALL SELECT '001_combos', 'tabla combo_productos', to_regclass('public.combo_productos') IS NOT NULL
  UNION ALL SELECT '001_combos', 'tabla pedido_combos', to_regclass('public.pedido_combos') IS NOT NULL
  UNION ALL SELECT '001_combos', 'columna pedido_detalles.pedido_combo_id',
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='pedido_detalles' AND column_name='pedido_combo_id')
  UNION ALL SELECT '002_reservas', 'columna pedidos.motivo_cancelacion',
    EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='pedidos' AND column_name='motivo_cancelacion')
  UNION ALL SELECT '002_reservas', 'índice idx_pedidos_reservas_pendientes', to_regclass('public.idx_pedidos_reservas_pendientes') IS NOT NULL
  UNION ALL SELECT '003_auditoria_pagos', 'tabla auditoria_pagos', to_regclass('public.auditoria_pagos') IS NOT NULL
)
SELECT migracion,
       CASE WHEN bool_and(existe) THEN 'ya aplicada'
            WHEN bool_or(existe) THEN '⚠ PARCIAL: revisar antes de continuar'
            ELSE 'pendiente' END AS estado,
       string_agg(objeto || CASE WHEN existe THEN ' (existe)' ELSE '' END, ', ' ORDER BY objeto) AS detalle
FROM objetos
GROUP BY migracion
ORDER BY migracion;

\echo
\echo '=== 4. Posibles conflictos ==='
-- Los combos guardan varias filas del mismo producto en un pedido:
-- una restricción ÚNICA (pedido_id, producto_id) lo impediría.
SELECT 'Única (pedido_id, producto_id) en pedido_detalles' AS revision,
       CASE WHEN EXISTS (
         SELECT 1 FROM pg_index i
         JOIN pg_class t ON t.oid = i.indrelid AND t.relname = 'pedido_detalles'
         WHERE i.indisunique AND NOT i.indisprimary
           AND (SELECT array_agg(a.attname::text ORDER BY a.attname)
                FROM pg_attribute a WHERE a.attrelid = t.oid AND a.attnum = ANY (i.indkey))
               = ARRAY['pedido_id', 'producto_id']
       ) THEN '✖ EXISTE: avisar antes de migrar' ELSE '✔ no existe' END AS resultado
UNION ALL
SELECT 'Tipos de id (productos / pedidos / administradores)',
       string_agg(table_name || '=' || data_type, ', ' ORDER BY table_name)
FROM information_schema.columns
WHERE table_schema = 'public' AND column_name = 'id'
  AND table_name IN ('productos', 'pedidos', 'administradores')
UNION ALL
SELECT 'Restricción de tipos en movimientos_inventario',
       COALESCE((SELECT string_agg(pg_get_constraintdef(c.oid), ' | ')
                 FROM pg_constraint c
                 WHERE c.conrelid = 'public.movimientos_inventario'::regclass AND c.contype = 'c'
                   AND pg_get_constraintdef(c.oid) ILIKE '%tipo%'), 'sin restricción (✔)')
UNION ALL
SELECT 'Estados de pago presentes en pedidos',
       (SELECT string_agg(DISTINCT estado_pago, ', ') FROM pedidos)
UNION ALL
SELECT 'Canales de venta presentes en pedidos',
       (SELECT string_agg(DISTINCT canal_venta, ', ') FROM pedidos);

\echo
\echo '=== 5. Pedidos que se CANCELARÍAN solos al desplegar (reserva > 48 h) ==='
\echo '    Web, pendientes, sin pago y sin ningún comprobante. Si quieres conservar'
\echo '    alguno, márcalo como «confirmado» en el panel ANTES de desplegar.'
SELECT p.codigo,
       to_char(p.creado_en AT TIME ZONE 'America/Guayaquil', 'YYYY-MM-DD HH24:MI') AS creado_ecuador,
       floor(extract(epoch FROM (now() - p.creado_en)) / 3600)::int AS horas,
       p.total,
       (SELECT COALESCE(sum(d.cantidad), 0) FROM pedido_detalles d WHERE d.pedido_id = p.id) AS unidades_que_vuelven_al_stock
FROM pedidos p
WHERE p.estado = 'pendiente'
  AND p.estado_pago = 'pendiente'
  AND p.canal_venta = 'web'
  AND p.creado_en < now() - interval '48 hours'
  AND NOT EXISTS (SELECT 1 FROM comprobantes_pago c WHERE c.pedido_id = p.id)
ORDER BY p.creado_en;

\echo
\echo '=== 6. Resumen de datos (solo conteos) ==='
SELECT (SELECT count(*) FROM productos) AS productos,
       (SELECT count(*) FROM productos WHERE activo AND stock > 0) AS productos_a_la_venta,
       (SELECT count(*) FROM pedidos) AS pedidos,
       (SELECT count(*) FROM pedidos WHERE estado = 'pendiente') AS pedidos_pendientes,
       (SELECT count(*) FROM comprobantes_pago WHERE estado = 'pendiente') AS comprobantes_en_revision,
       (SELECT count(*) FROM cupones WHERE activo) AS cupones_activos,
       pg_size_pretty(pg_database_size(current_database())) AS tamano_base;

ROLLBACK;
\echo
\echo 'Revisión terminada. No se modificó nada (transacción de solo lectura + ROLLBACK).'
