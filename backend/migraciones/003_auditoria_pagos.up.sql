-- TOKEN GAMES
-- Migración 003: auditoría de cambios manuales de pago (aplicar)
--
-- Solo crea una tabla nueva y su índice: no modifica tablas ni datos
-- existentes. Cada vez que un administrador marca un pedido como pagado
-- (o lo devuelve a pendiente) desde el panel, se guarda una fila aquí.
--
-- Ejecutar con: node migrar.js up 003_auditoria_pagos --bd token_local

BEGIN;

CREATE TABLE public.auditoria_pagos (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pedido_id bigint NOT NULL REFERENCES public.pedidos(id),
    -- Si el administrador se elimina, la fila se conserva con su nombre.
    administrador_id bigint REFERENCES public.administradores(id) ON DELETE SET NULL,
    administrador_usuario character varying(80) NOT NULL,
    estado_anterior character varying(20) NOT NULL,
    estado_nuevo character varying(20) NOT NULL,
    metodo character varying(30),
    referencia character varying(120),
    motivo text,
    creado_en timestamp with time zone DEFAULT CURRENT_TIMESTAMP NOT NULL,
    CONSTRAINT auditoria_pagos_estados_check CHECK (
        estado_anterior IN ('pendiente', 'pagado')
        AND estado_nuevo IN ('pendiente', 'pagado')
        AND estado_anterior <> estado_nuevo
    ),
    CONSTRAINT auditoria_pagos_metodo_check CHECK (
        metodo IS NULL
        OR metodo IN ('efectivo', 'transferencia', 'deposito', 'tarjeta', 'otro')
    ),
    CONSTRAINT auditoria_pagos_motivo_check CHECK (motivo IS NULL OR length(motivo) <= 500)
);

CREATE INDEX idx_auditoria_pagos_pedido
    ON public.auditoria_pagos USING btree (pedido_id, creado_en);

COMMIT;
