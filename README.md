# HelloWorld Cup 2 — Feria Industrial Week

Sistema de operación para una feria de emprendedores: **punto de venta, inventario y reportes offline-first**, con cobros en **bolívares (Bs)** y **dólares ($)**, tasa del día, **vuelto mixto**, detección de **pagos móviles repetidos** y sincronización segura.

## Estructura

```
hw2-entrega/
└── frontend/          Aplicación web (React + TypeScript + Vite)
    ├── docs/          Reglas de negocio (roles, cobros, offline, reportes)
    ├── src/           Código fuente
    └── README.md      Documentación del frontend
```

## Inicio rápido

```bash
cd frontend
pnpm install
pnpm dev
```

Abre `http://localhost:5173` y elige un perfil de demostración (emprendedor u organizador). También puedes entrar como comprador desde **Ver feria**.

```bash
pnpm build       # typecheck + build de producción
pnpm typecheck   # solo TypeScript
```

## Documentación

- [`frontend/README.md`](frontend/README.md) — visión general, stack, rutas y arquitectura.
- [`frontend/docs/roles-y-permisos.md`](frontend/docs/roles-y-permisos.md)
- [`frontend/docs/cobros-multimoneda-y-pagos.md`](frontend/docs/cobros-multimoneda-y-pagos.md)
- [`frontend/docs/offline-y-sincronizacion.md`](frontend/docs/offline-y-sincronizacion.md)
- [`frontend/docs/reportes.md`](frontend/docs/reportes.md)

## Nota

El backend es **simulado** en el cliente (`localStorage` + IndexedDB) para demostrar el flujo completo sin servidor. Todo corre en el navegador.
