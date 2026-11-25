-- TOKEN GAMES
-- Migración 001: módulo de Combos TOKEN GAMES (aplicar)
--
-- Solo agrega objetos nuevos. No modifica datos existentes ni restricciones
-- previas. La única alteración sobre una tabla existente es una columna
-- NULL en pedido_detalles, que no afecta a las filas ni a los INSERT actuales.
--
-- Ejecutar con: node migrar.js up 001_combos --bd <nombre_base>

BEGIN;

-- Combos promocionales. No tienen stock propio: su disponibilidad se calcula
-- con el stock real de los productos que los componen.
CREATE TABLE public.combos (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    nombre character varying(120) NOT NULL,
    descripcion text DEFAULT ''::text NOT NULL,
    imagen character varying(500),
    precio_promocional numeric(10,2) NOT NULL,
    etiqueta character varying(20),
    estado character varying(12) DEFAULT 'inactivo'::character varying NOT NULL,
    orden integer DEFAULT 0 NOT NULL,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    actualizado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT combos_nombre_check CHECK (char_length(btrim(nombre)) >= 3),
    CONSTRAINT combos_precio_promocional_check CHECK (precio_promocional > (0)::numeric),
    CONSTRAINT combos_etiqueta_check CHECK (
        etiqueta IS NULL OR
        etiqueta::text = ANY (ARRAY['combo_especial', 'oferta', 'nuevo', 'mas_vendido'])
    ),
    CONSTRAINT combos_estado_check CHECK (
        estado::text = ANY (ARRAY['activo', 'inactivo', 'archivado'])
    )
);

CREATE INDEX idx_combos_estado ON public.combos USING btree (estado, orden);

-- Productos que integran cada combo y cuántas unidades lleva cada uno.
CREATE TABLE public.combo_productos (
    combo_id bigint NOT NULL,
    producto_id bigint NOT NULL,
    cantidad integer NOT NULL,
    CONSTRAINT combo_productos_pkey PRIMARY KEY (combo_id, producto_id),
    CONSTRAINT combo_productos_cantidad_check CHECK (cantidad >= 1 AND cantidad <= 100),
    CONSTRAINT combo_productos_combo_id_fkey FOREIGN KEY (combo_id)
        REFERENCES public.combos(id) ON DELETE CASCADE,
    CONSTRAINT combo_productos_producto_id_fkey FOREIGN KEY (producto_id)
        REFERENCES public.productos(id) ON DELETE RESTRICT
);

CREATE INDEX idx_combo_productos_producto ON public.combo_productos USING btree (producto_id);

-- Fotografía del combo en el momento de la venta. Conserva nombre y precios
-- aunque el combo se edite o archive después.
CREATE TABLE public.pedido_combos (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pedido_id bigint NOT NULL,
    combo_id bigint,
    combo_nombre character varying(120) NOT NULL,
    cantidad integer NOT NULL,
    precio_unitario numeric(10,2) NOT NULL,
    precio_normal_unitario numeric(10,2) NOT NULL,
    subtotal numeric(12,2) NOT NULL,
    ahorro numeric(12,2) DEFAULT 0 NOT NULL,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT pedido_combos_cantidad_check CHECK (cantidad > 0),
    CONSTRAINT pedido_combos_precio_unitario_check CHECK (precio_unitario > (0)::numeric),
    CONSTRAINT pedido_combos_precio_normal_check CHECK (precio_normal_unitario > (0)::numeric),
    CONSTRAINT pedido_combos_subtotal_check CHECK (subtotal >= (0)::numeric),
    CONSTRAINT pedido_combos_ahorro_check CHECK (ahorro >= (0)::numeric),
    CONSTRAINT pedido_combos_pedido_id_fkey FOREIGN KEY (pedido_id)
        REFERENCES public.pedidos(id),
    CONSTRAINT pedido_combos_combo_id_fkey FOREIGN KEY (combo_id)
        REFERENCES public.combos(id) ON DELETE SET NULL
);

CREATE INDEX idx_pedido_combos_pedido ON public.pedido_combos USING btree (pedido_id);
CREATE INDEX idx_pedido_combos_combo ON public.pedido_combos USING btree (combo_id);

-- Vincula cada componente vendido con su combo. NULL = producto vendido suelto.
ALTER TABLE public.pedido_detalles
    ADD COLUMN pedido_combo_id bigint;

ALTER TABLE public.pedido_detalles
    ADD CONSTRAINT pedido_detalles_pedido_combo_id_fkey FOREIGN KEY (pedido_combo_id)
        REFERENCES public.pedido_combos(id);

CREATE INDEX idx_pedido_detalles_pedido_combo
    ON public.pedido_detalles USING btree (pedido_combo_id)
    WHERE pedido_combo_id IS NOT NULL;

COMMIT;
