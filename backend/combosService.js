/*
  TOKEN GAMES
  Servicio de Combos TOKEN GAMES.

  Reglas:
  - Los combos no tienen stock propio. Se venden descontando el stock real de
    cada producto que los integra.
  - El precio del combo se reparte entre sus componentes (al centavo exacto),
    de modo que SUM(pedido_detalles.subtotal) siga coincidiendo con el
    subtotal del pedido y los reportes de ingresos/costos no cambien.
  - Si el precio individual del combo cae por debajo del promocional, se cobra
    el menor de los dos: el cliente nunca paga más por llevar el combo.
*/

export const LIMITES_COMBO = Object.freeze({
  combosPorPedido: 10,
  cantidadPorCombo: 20,
  componentesMin: 2,
  componentesMax: 10,
  unidadesPorComponente: 100,
  margenBajo: 0.15,
  stockBajo: 3
});

export const ETIQUETAS_COMBO = Object.freeze([
  "combo_especial",
  "oferta",
  "nuevo",
  "mas_vendido"
]);

export const ESTADOS_COMBO = Object.freeze([
  "activo",
  "inactivo",
  "archivado"
]);

// ============================================
// AUXILIARES
// ============================================

export function errorCombo(mensaje, status = 400) {
  const error = new Error(mensaje);
  error.status = status;
  return error;
}

export function idValido(id) {
  return (
    /^[1-9]\d*$/.test(String(id)) &&
    Number.isSafeInteger(Number(id))
  );
}

// numeric(10,2) llega como texto desde PostgreSQL.
export function aCentavos(valor) {
  const numero = Number(valor);

  if (!Number.isFinite(numero)) {
    throw new Error("Importe inválido en la base de datos.");
  }

  return Math.round((numero + Number.EPSILON) * 100);
}

export function aDinero(centavos) {
  return Number((centavos / 100).toFixed(2));
}

function textoDinero(centavos) {
  return (centavos / 100).toFixed(2);
}

// ============================================
// VALIDAR LISTA DE COMBOS DEL CARRITO
// ============================================

export function validarListaCombos(combos) {
  if (combos === undefined || combos === null) {
    return [];
  }

  if (
    !Array.isArray(combos) ||
    combos.length > LIMITES_COMBO.combosPorPedido
  ) {
    throw errorCombo(
      `El pedido admite hasta ${LIMITES_COMBO.combosPorPedido} combos distintos.`
    );
  }

  const ids = new Set();

  for (const item of combos) {
    if (
      !item ||
      !idValido(item.id) ||
      !Number.isInteger(item.cantidad) ||
      item.cantidad < 1 ||
      item.cantidad > LIMITES_COMBO.cantidadPorCombo ||
      ids.has(String(item.id))
    ) {
      throw errorCombo("Combos o cantidades inválidas.");
    }

    ids.add(String(item.id));
  }

  return combos.map((item) => ({
    id: String(item.id),
    cantidad: item.cantidad
  }));
}

// ============================================
// CARGAR COMBOS ACTIVOS PARA UNA VENTA
// ============================================

export async function cargarCombosParaVenta(client, lista) {
  if (!lista.length) {
    return [];
  }

  const ids = lista.map((c) => c.id);

  // FOR SHARE: impide que el combo se edite mientras se registra la venta.
  const combos = await client.query(
    `
    SELECT id, nombre, precio_promocional::text AS precio_promocional
    FROM combos
    WHERE estado = 'activo'
      AND id = ANY($1::bigint[])
    ORDER BY id
    FOR SHARE
    `,
    [ids]
  );

  if (combos.rows.length !== ids.length) {
    throw errorCombo(
      "Uno o más combos ya no están disponibles.",
      409
    );
  }

  const componentes = await client.query(
    `
    SELECT combo_id, producto_id, cantidad
    FROM combo_productos
    WHERE combo_id = ANY($1::bigint[])
    ORDER BY combo_id, producto_id
    `,
    [ids]
  );

  const porCombo = new Map();

  for (const fila of componentes.rows) {
    const clave = String(fila.combo_id);

    if (!porCombo.has(clave)) {
      porCombo.set(clave, []);
    }

    porCombo.get(clave).push({
      productoId: String(fila.producto_id),
      cantidad: Number(fila.cantidad)
    });
  }

  const mapaCombos = new Map(
    combos.rows.map((c) => [String(c.id), c])
  );

  return lista.map((item) => {
    const combo = mapaCombos.get(item.id);
    const componentesCombo = porCombo.get(item.id) || [];

    if (!componentesCombo.length) {
      throw errorCombo(
        `El combo ${combo.nombre} no tiene productos configurados.`,
        409
      );
    }

    return {
      id: item.id,
      nombre: combo.nombre,
      cantidad: item.cantidad,
      precioPromocionalCentavos: aCentavos(combo.precio_promocional),
      componentes: componentesCombo
    };
  });
}

// ============================================
// DEMANDA TOTAL DE UNIDADES POR PRODUCTO
// ============================================

export function construirDemanda(productosSueltos, combos) {
  const demanda = new Map();

  const sumar = (id, unidades) => {
    const clave = String(id);
    demanda.set(clave, (demanda.get(clave) || 0) + unidades);
  };

  for (const item of productosSueltos || []) {
    sumar(item.id, item.cantidad);
  }

  for (const combo of combos) {
    for (const componente of combo.componentes) {
      sumar(
        componente.productoId,
        componente.cantidad * combo.cantidad
      );
    }
  }

  return demanda;
}

// ============================================
// BLOQUEAR PRODUCTOS Y VALIDAR STOCK CONJUNTO
// ============================================

export async function bloquearProductos(client, ids, bloquear = true) {
  const consulta = await client.query(
    `
    SELECT id, nombre, precio, costo, stock
    FROM productos
    WHERE activo = TRUE
      AND id = ANY($1::bigint[])
    ORDER BY id
    ${bloquear ? "FOR UPDATE" : ""}
    `,
    [ids]
  );

  if (consulta.rows.length !== ids.length) {
    throw errorCombo(
      "Hay productos que ya no están disponibles.",
      409
    );
  }

  return new Map(
    consulta.rows.map((p) => [String(p.id), p])
  );
}

export function validarStockConjunto(mapa, demanda) {
  for (const [id, unidades] of demanda) {
    const producto = mapa.get(id);

    if (!producto || unidades > Number(producto.stock)) {
      throw errorCombo(
        `Stock insuficiente para ${producto?.nombre || "un producto"}.`,
        409
      );
    }
  }
}

export function subtotalSueltosCentavos(productosSueltos, mapa) {
  let total = 0;

  for (const item of productosSueltos || []) {
    const producto = mapa.get(String(item.id));
    const precio = aCentavos(producto.precio);

    if (precio <= 0) {
      throw new Error("Precio inválido en el catálogo.");
    }

    total += precio * item.cantidad;
  }

  return total;
}

// ============================================
// REPARTO EXACTO DEL PRECIO DEL COMBO
// ============================================

/*
  Devuelve las líneas de pedido_detalles del combo y su resumen.

  1. Precio cobrado por combo = min(promocional, suma de precios individuales).
  2. Cada unidad recibe primero 1 centavo (pedido_detalles exige precio > 0).
  3. El resto se reparte en proporción al valor individual de cada
     componente, con el método del mayor residuo.
  4. Si el importe de un componente no se divide exacto entre sus unidades,
     se generan dos filas (p. ej. 2 u. a 8,33 y 1 u. a 8,34).
*/
export function repartirPrecioCombo(combo, mapaProductos) {
  const componentes = combo.componentes.map((c) => {
    const producto = mapaProductos.get(c.productoId);

    return {
      producto,
      unidades: c.cantidad * combo.cantidad,
      unidadesPorCombo: c.cantidad,
      precioCentavos: aCentavos(producto.precio)
    };
  });

  const normalUnitario = componentes.reduce(
    (suma, c) => suma + c.precioCentavos * c.unidadesPorCombo,
    0
  );

  const precioUnitario = Math.min(
    combo.precioPromocionalCentavos,
    normalUnitario
  );

  const total = precioUnitario * combo.cantidad;
  const unidadesTotales = componentes.reduce(
    (suma, c) => suma + c.unidades,
    0
  );

  if (total < unidadesTotales) {
    throw errorCombo(
      `El precio del combo ${combo.nombre} es demasiado bajo para sus productos.`,
      409
    );
  }

  const restante = BigInt(total - unidadesTotales);
  const pesos = componentes.map(
    (c) => BigInt(c.precioCentavos * c.unidades)
  );
  const pesoTotal = pesos.reduce((a, b) => a + b, 0n);

  const asignado = componentes.map((c, i) => {
    const exacto = restante * pesos[i];

    return {
      indice: i,
      centavos: c.unidades + Number(exacto / pesoTotal),
      residuo: exacto % pesoTotal
    };
  });

  let sobrante =
    total - asignado.reduce((s, a) => s + a.centavos, 0);

  [...asignado]
    .sort((a, b) =>
      a.residuo === b.residuo
        ? a.indice - b.indice
        : (b.residuo > a.residuo ? 1 : -1)
    )
    .forEach((a) => {
      if (sobrante > 0) {
        a.centavos += 1;
        sobrante -= 1;
      }
    });

  const lineas = [];

  componentes.forEach((c, i) => {
    const importe = asignado[i].centavos;
    const base = Math.floor(importe / c.unidades);
    const extra = importe - base * c.unidades;

    if (c.unidades - extra > 0) {
      lineas.push({
        producto: c.producto,
        cantidad: c.unidades - extra,
        precioCentavos: base
      });
    }

    if (extra > 0) {
      lineas.push({
        producto: c.producto,
        cantidad: extra,
        precioCentavos: base + 1
      });
    }
  });

  return {
    lineas,
    resumen: {
      comboId: combo.id,
      nombre: combo.nombre,
      cantidad: combo.cantidad,
      precioUnitarioCentavos: precioUnitario,
      precioNormalUnitarioCentavos: normalUnitario,
      subtotalCentavos: total,
      ahorroCentavos: (normalUnitario - precioUnitario) * combo.cantidad
    }
  };
}

// ============================================
// REGISTRO EN BASE DE DATOS
// ============================================

export async function insertarPedidoCombo(client, pedidoId, resumen) {
  const resultado = await client.query(
    `
    INSERT INTO pedido_combos (
      pedido_id,
      combo_id,
      combo_nombre,
      cantidad,
      precio_unitario,
      precio_normal_unitario,
      subtotal,
      ahorro
    )
    VALUES ($1, $2, $3, $4, $5::numeric, $6::numeric, $7::numeric, $8::numeric)
    RETURNING id
    `,
    [
      pedidoId,
      resumen.comboId,
      resumen.nombre,
      resumen.cantidad,
      textoDinero(resumen.precioUnitarioCentavos),
      textoDinero(resumen.precioNormalUnitarioCentavos),
      textoDinero(resumen.subtotalCentavos),
      textoDinero(resumen.ahorroCentavos)
    ]
  );

  return resultado.rows[0].id;
}

/*
  Inserta detalles, movimientos de inventario y descuenta stock.
  stockActual (Map id -> número) se actualiza en cada fila, para que
  stock_anterior/stock_nuevo sean correctos aunque un producto aparezca
  varias veces (suelto y dentro de uno o más combos).
*/
export async function registrarLineas(
  client,
  { pedidoId, lineas, stockActual, pedidoComboId = null, observacion }
) {
  for (const linea of lineas) {
    const id = String(linea.producto.id);
    const stockAnterior = stockActual.get(id);
    const stockNuevo = stockAnterior - linea.cantidad;

    if (stockNuevo < 0) {
      throw errorCombo(
        `Stock insuficiente para ${linea.producto.nombre}.`,
        409
      );
    }

    await client.query(
      `
      INSERT INTO pedido_detalles (
        pedido_id,
        producto_id,
        producto_nombre,
        cantidad,
        precio_unitario,
        costo_unitario,
        subtotal,
        pedido_combo_id
      )
      VALUES (
        $1, $2, $3,
        $4::integer,
        $5::numeric,
        $6::numeric,
        $4::integer * $5::numeric,
        $7
      )
      `,
      [
        pedidoId,
        linea.producto.id,
        linea.producto.nombre,
        linea.cantidad,
        textoDinero(linea.precioCentavos),
        linea.producto.costo,
        pedidoComboId
      ]
    );

    await client.query(
      `
      INSERT INTO movimientos_inventario (
        producto_id,
        tipo,
        cantidad,
        stock_anterior,
        stock_nuevo,
        pedido_id,
        observacion
      )
      VALUES ($1, 'reserva_pedido', $2, $3, $4, $5, $6)
      `,
      [
        linea.producto.id,
        -linea.cantidad,
        stockAnterior,
        stockNuevo,
        pedidoId,
        observacion
      ]
    );

    await client.query(
      `
      UPDATE productos
      SET
        stock = stock - $1,
        actualizado_en = CURRENT_TIMESTAMP
      WHERE id = $2
      `,
      [linea.cantidad, linea.producto.id]
    );

    stockActual.set(id, stockNuevo);
  }
}

export function lineasSueltas(productosSueltos, mapa) {
  return (productosSueltos || []).map((item) => {
    const producto = mapa.get(String(item.id));

    return {
      producto,
      cantidad: item.cantidad,
      precioCentavos: aCentavos(producto.precio)
    };
  });
}

export function stockInicial(mapa) {
  return new Map(
    [...mapa.values()].map((p) => [String(p.id), Number(p.stock)])
  );
}

/*
  Registra en una transacción ya abierta los productos sueltos y los combos
  de un pedido. Devuelve el resumen de combos registrados.
*/
export async function registrarVentaConCombos(
  client,
  { pedidoId, productosSueltos, combos, mapa, observacion }
) {
  const stockActual = stockInicial(mapa);

  await registrarLineas(client, {
    pedidoId,
    lineas: lineasSueltas(productosSueltos, mapa),
    stockActual,
    observacion
  });

  const registrados = [];

  for (const combo of combos) {
    const { lineas, resumen } = repartirPrecioCombo(combo, mapa);
    const pedidoComboId = await insertarPedidoCombo(client, pedidoId, resumen);

    await registrarLineas(client, {
      pedidoId,
      lineas,
      stockActual,
      pedidoComboId,
      observacion: `${observacion} · Combo ${combo.nombre}`.slice(0, 500)
    });

    registrados.push({
      id: Number(combo.id),
      nombre: combo.nombre,
      cantidad: combo.cantidad,
      precio_unitario: aDinero(resumen.precioUnitarioCentavos),
      precio_normal_unitario: aDinero(resumen.precioNormalUnitarioCentavos),
      subtotal: aDinero(resumen.subtotalCentavos),
      ahorro: aDinero(resumen.ahorroCentavos)
    });
  }

  return registrados;
}

/*
  Calcula sin bloquear (o bloqueando) el subtotal de combos de un carrito,
  usado al validar cupones y en el pedido.
*/
export function subtotalCombosCentavos(combos, mapa) {
  return combos.reduce(
    (suma, combo) =>
      suma + repartirPrecioCombo(combo, mapa).resumen.subtotalCentavos,
    0
  );
}

// ============================================
// CONSULTA Y MÉTRICAS (TIENDA Y ADMINISTRACIÓN)
// ============================================

export async function consultarCombos(conexion, { ids = null, estados = null } = {}) {
  const condiciones = [];
  const valores = [];

  if (ids) {
    valores.push(ids);
    condiciones.push(`c.id = ANY($${valores.length}::bigint[])`);
  }

  if (estados) {
    valores.push(estados);
    condiciones.push(`c.estado = ANY($${valores.length}::text[])`);
  }

  const resultado = await conexion.query(
    `
    SELECT
      c.id,
      c.nombre,
      c.descripcion,
      c.imagen,
      c.precio_promocional::text AS precio_promocional,
      c.etiqueta,
      c.estado,
      c.orden,
      c.creado_en,
      c.actualizado_en,
      COALESCE(
        json_agg(
          json_build_object(
            'producto_id', p.id,
            'codigo', p.codigo,
            'nombre', p.nombre,
            'categoria', p.categoria,
            'imagen', p.imagen,
            'cantidad', cp.cantidad,
            'precio', p.precio::text,
            'costo', p.costo::text,
            'stock', p.stock,
            'activo', p.activo
          )
          ORDER BY p.nombre, p.id
        ) FILTER (WHERE p.id IS NOT NULL),
        '[]'::json
      ) AS componentes
    FROM combos c
    LEFT JOIN combo_productos cp ON cp.combo_id = c.id
    LEFT JOIN productos p ON p.id = cp.producto_id
    ${condiciones.length ? `WHERE ${condiciones.join(" AND ")}` : ""}
    GROUP BY c.id
    ORDER BY c.orden ASC, c.id DESC
    `,
    valores
  );

  return resultado.rows;
}

export function calcularMetricasCombo(combo) {
  const componentes = combo.componentes || [];

  let normal = 0;
  let costo = 0;
  let disponibles = componentes.length ? Infinity : 0;
  let componenteInactivo = false;

  for (const c of componentes) {
    normal += aCentavos(c.precio) * c.cantidad;
    costo += aCentavos(c.costo) * c.cantidad;

    if (!c.activo) {
      componenteInactivo = true;
      disponibles = 0;
    } else {
      disponibles = Math.min(
        disponibles,
        Math.floor(Number(c.stock) / c.cantidad)
      );
    }
  }

  if (!Number.isFinite(disponibles)) {
    disponibles = 0;
  }

  const promocional = aCentavos(combo.precio_promocional);
  const efectivo = normal > 0 ? Math.min(promocional, normal) : promocional;
  const ahorro = Math.max(0, normal - efectivo);
  const margen = efectivo - costo;

  const alertas = [];

  if (!componentes.length) alertas.push("sin_productos");
  if (componenteInactivo) alertas.push("componente_inactivo");
  if (margen <= 0) alertas.push("no_rentable");
  else if (margen / efectivo < LIMITES_COMBO.margenBajo) alertas.push("margen_bajo");
  if (disponibles === 0) alertas.push("sin_stock");
  else if (disponibles <= LIMITES_COMBO.stockBajo) alertas.push("stock_bajo");
  if (promocional >= normal) alertas.push("sin_ahorro");

  return {
    precio_normal: aDinero(normal),
    precio_promocional: aDinero(promocional),
    precio_efectivo: aDinero(efectivo),
    costo_total: aDinero(costo),
    ahorro: aDinero(ahorro),
    porcentaje_ahorro: normal > 0 ? Math.round((ahorro / normal) * 1000) / 10 : 0,
    margen: aDinero(margen),
    porcentaje_margen: efectivo > 0 ? Math.round((margen / efectivo) * 1000) / 10 : 0,
    disponibles,
    alertas
  };
}

// Versión pública: sin costos, márgenes ni datos internos.
export function comboPublico(combo) {
  const m = calcularMetricasCombo(combo);

  return {
    id: Number(combo.id),
    nombre: combo.nombre,
    descripcion: combo.descripcion,
    imagen: combo.imagen,
    etiqueta: combo.etiqueta,
    precio_normal: m.precio_normal,
    precio_promocional: m.precio_efectivo,
    ahorro: m.ahorro,
    porcentaje_ahorro: m.porcentaje_ahorro,
    disponibles: m.disponibles,
    componentes: combo.componentes.map((c) => ({
      producto_id: Number(c.producto_id),
      nombre: c.nombre,
      categoria: c.categoria,
      imagen: c.imagen,
      cantidad: c.cantidad,
      precio: aDinero(aCentavos(c.precio))
    }))
  };
}

export function comboAdmin(combo) {
  return {
    id: Number(combo.id),
    nombre: combo.nombre,
    descripcion: combo.descripcion,
    imagen: combo.imagen,
    etiqueta: combo.etiqueta,
    estado: combo.estado,
    orden: combo.orden,
    creado_en: combo.creado_en,
    actualizado_en: combo.actualizado_en,
    componentes: combo.componentes.map((c) => ({
      producto_id: Number(c.producto_id),
      codigo: c.codigo,
      nombre: c.nombre,
      categoria: c.categoria,
      imagen: c.imagen,
      cantidad: c.cantidad,
      precio: aDinero(aCentavos(c.precio)),
      costo: aDinero(aCentavos(c.costo)),
      stock: Number(c.stock),
      activo: c.activo
    })),
    ...calcularMetricasCombo(combo)
  };
}
