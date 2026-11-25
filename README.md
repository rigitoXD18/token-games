# TOKEN GAMES · Tienda de videojuegos y streaming

Tienda en línea (React + Vite) con panel administrativo y backend (Express + PostgreSQL)
para vender videojuegos, consolas, gift cards, accesorios y servicios de streaming.

Conserva la misma estructura y funciones del proyecto anterior: catálogo con filtros y
buscador, favoritos, carrito con cupones, combos, pedidos por WhatsApp, seguimiento de
pedido, políticas, y un panel con dashboard, pedidos, ventas manuales, inventario,
movimientos, finanzas, costos, promociones, combos y catálogo PDF.

## Puesta en marcha

```bash
# Frontend
npm install
npm run dev            # http://localhost:5173  (panel en /admin)

# Backend (en otra terminal)
cd backend
npm install
npm run dev:local      # base local de Docker: contenedor "token-pg", base "token_local", puerto 5433
npm run demo:local     # carga productos y combos de ejemplo (prefijo DEMO-)
```

## Datos que debes revisar antes de publicar

| Qué | Dónde |
| --- | --- |
| WhatsApp y correo de la tienda | `src/configComercial.js` |
| URL del backend en producción | variable `VITE_API_URL` (o `src/apiConfig.js`) |
| Razón social, RUC y datos legales | `src/PoliticasToken.jsx` (constante `DATOS`) |
| WhatsApp para el QR del catálogo PDF | variable de entorno `WHATSAPP_TOKEN` |
| Carpeta de fotos en el servidor | variable de entorno `TOKEN_STORAGE_DIR` |

Categorías del catálogo: **Videojuegos, Consolas, Streaming, Gift Cards y Accesorios**
(se eligen al crear un producto en el panel).

## Diseño

- Identidad nueva "Neon HUD": fondo de cuadrícula, acentos cian / violeta / lima,
  botones con esquinas cortadas, tarjetas con marcos de mira y tipografías
  Chakra Petch + Outfit (Google Fonts).
- Capas de estilo propias: `src/estilos/token-gamer.css` (tienda) y
  `src/estilos/token-admin.css` (panel). Se cargan al final y se pueden ajustar sin tocar
  los componentes.
- Mascotas originales **Nova** (exploradora gamer) y **Bit** (robot de soporte), y logo
  nuevo en `public/`.
- Accesibilidad: botones de acción con contraste AA, foco de teclado visible y
  animaciones que respetan "reducir movimiento".
