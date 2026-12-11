# IW Feria — Frontend

Sistema de **punto de venta, inventario y reportes offline-first** para la feria **Industrial Week** (reto HelloWorld Cup 2).

Permite que cada stand venda, controle su inventario y cobre en **bolívares (Bs)** y **dólares ($)** con tasa del día, vuelto mixto y detección de pagos móviles repetidos, incluso **sin conexión a internet**. El organizador obtiene una vista consolidada de la feria.

---

## Stack

| Capa | Tecnología |
|---|---|
| UI | React 18 + TypeScript + Vite |
| Estilos | Tailwind CSS (design system propio) |
| Estado | Zustand |
| Persistencia local | Dexie sobre **IndexedDB** |
| Ruteo | React Router 6 |
| Íconos / QR | lucide-react · `qrcode` |

> No requiere backend real: la app funciona contra un **servidor simulado** que vive en `localStorage`. Toda la operación offline se guarda en IndexedDB.

---

## Cómo ejecutar

```bash
pnpm install
pnpm dev        # http://localhost:5173
pnpm build      # typecheck + build de producción
pnpm preview    # sirve el build
pnpm typecheck  # solo TypeScript
```

> También funciona con `npm install` / `npm run dev`.

---

## Cuentas de demostración

| Rol | Perfil | Stand |
|---|---|---|
| Emprendedor | Ana Rojas | Café Andino ☕ |
| Emprendedor | Luis Paredes | Dulce Tropa 🍰 |
| Emprendedor | María Silva | TecnoExpress 🎧 |
| Emprendedor | José León | Arte Manos 🧶 |
| Organizador | Carlos Méndez | Toda la feria |

El **comprador** no necesita cuenta: entra a `#/feria` o escanea el QR de un stand.

---

## Rutas principales

| Ruta | Rol | Pantalla |
|---|---|---|
| `/login` | Público | Selección de perfil demo |
| `/e/pos` | Emprendedor | Punto de venta (caja) |
| `/e/inventario` | Emprendedor | Catálogo y stock |
| `/e/reporte` | Emprendedor | Reporte diario del stand |
| `/o` | Organizador | Panel general + tasa del día |
| `/o/reportes` | Organizador | Reporte consolidado de la feria |
| `/feria` | Comprador | Catálogo de stands |
| `/stand/:qrCode` | Comprador | Catálogo público por QR |

Las rutas de rol están protegidas por `RequireRole`; un emprendedor solo accede a su propio stand.

---

## Arquitectura offline-first

1. **Local-first:** las ventas se escriben primero en IndexedDB (Dexie), nunca se bloquean por red.
2. **Identidad única:** cada venta usa un `sale.id` (UUID) que actúa como **clave de idempotencia**.
3. **Cola de sincronización:** las ventas quedan en estado `pending` y se empujan al reconectar.
4. **Servidor simulado:** deduplica por `sale.id` y valida stock; reintentar no descuenta dos veces.
5. **Conflictos de stock:** si el servidor no tiene stock suficiente, la venta pasa a `conflict` con detalle.
6. **Indicadores visibles:** estado *Online / Sin conexión / Sincronizando*, contador de ventas pendientes y conflictos.

Detalle completo en [`docs/offline-y-sincronizacion.md`](./docs/offline-y-sincronizacion.md).

---

## Documentación

- [`docs/roles-y-permisos.md`](./docs/roles-y-permisos.md)
- [`docs/cobros-multimoneda-y-pagos.md`](./docs/cobros-multimoneda-y-pagos.md)
- [`docs/offline-y-sincronizacion.md`](./docs/offline-y-sincronizacion.md)
- [`docs/reportes.md`](./docs/reportes.md)

---

## Estructura del proyecto

```
frontend/
├── docs/                     Documentación de negocio y reglas
├── public/                   Assets estáticos (favicon)
├── src/
│   ├── components/
│   │   ├── layout/           AppShell, ConnectionStatus, PublicHeader
│   │   ├── ui/               Design system (Button, Card, Modal, Badge…)
│   │   ├── StandQrButton.tsx QR descargable del stand
│   │   └── SyncBadge.tsx     Estado de sincronización
│   ├── domain/
│   │   ├── types.ts          Modelo de dominio
│   │   └── seed.ts           Datos semilla (stands, productos, usuarios)
│   ├── lib/
│   │   ├── db.ts             Dexie + seed idempotente
│   │   ├── mockServer.ts     Backend simulado idempotente
│   │   ├── sync.ts           Motor de sincronización
│   │   ├── duplicates.ts     Detección de pagos móviles repetidos
│   │   ├── currency.ts       Conversión, redondeo y vuelto mixto
│   │   ├── reports.ts        Agregaciones de reportes
│   │   └── rates.ts          Tasa del día
│   ├── pages/
│   │   ├── emprendedor/      POS, inventario, reporte
│   │   ├── organizador/      Panel y reporte general
│   │   └── comprador/        Catálogo público / QR
│   ├── store/                auth, connectivity, cart, toast
│   ├── App.tsx               Bootstrap, sincronización automática
│   └── router.tsx            Rutas y guards por rol
└── ...
```

---

## Flujos clave

1. **Preparación:** login → inventario y tasa del día.
2. **Descubrimiento:** comprador escanea el QR o entra a `/feria`.
3. **Venta:** productos → stock → pago en Bs/$ → alerta de pago repetido → vuelto mixto → confirmar.
4. **Sin internet:** el indicador cambia a *Sin conexión* y se puede seguir vendiendo.
5. **Reconexión:** las ventas `pending` se sincronizan sin duplicarse.
6. **Cierre:** reporte por stand y consolidado del organizador.

---

## Alcance de la demo

- El backend es **simulado** (cliente). En producción se reemplaza `lib/mockServer.ts` por una API real conservando el contrato de idempotencia.
- Todo corre en un dispositivo (una sola caja por navegador), pero el modelo de ventas ya incluye `standId`, `cashierId`, tasa y estado de sincronización para escalar a múltiples puestos.
- La tasa se guarda por fecha local (`YYYY-MM-DD`); la base de precios está en USD.
