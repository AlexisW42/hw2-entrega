# HelloWorld Cup 2 — Feria Industrial Week

Sistema integral para la operación de ferias de emprendedores: **punto de venta offline-first, catálogo público por QR, inventario con variaciones por color, delivery con mapa interactivo, recibos compartibles y reportes por periodo (`día`, `semana`, `mes`)**, con cobros en **dólares ($)**, **bolívares (Bs)** y **pesos colombianos (COP)**, **vuelto mixto** y detección de **pagos móviles repetidos**.

## Estructura

```text
hw2-entrega/
├── api/               API REST en Laravel 13 (JWT, SQLite, BCV/COP, reportes, delivery)
└── frontend/          Aplicación web en React + TypeScript + Vite (IndexedDB / Dexie + MapLibre)
    ├── docs/          Reglas de negocio (roles, cobros, offline, reportes)
    ├── src/           Código fuente
    └── README.md      Documentación del frontend
```

## Requisitos previos

- **PHP 8.3+** y **Composer**
- **Node.js 18+** y **npm** (o `pnpm`)

---

## Cómo levantar el proyecto

Necesitas dos terminales: una para el backend (`api/`) y otra para el frontend (`frontend/`).

### 1. Backend (Laravel API)

```bash
cd api
composer install
```

Si aún no tienes `.env` o base de datos configurada:

```bash
cp .env.example .env
php artisan key:generate
php artisan jwt:secret
php artisan storage:link
```

Ejecuta las migraciones, los datos de prueba (roles, usuarios, categorías, stand demo, tasas y ventas) y opcionalmente sincroniza las tasas reales del día:

```bash
php artisan migrate --seed
php artisan bcv:sync
```

Levanta el servidor de desarrollo en `http://127.0.0.1:8000`:

```bash
php artisan serve
```

### 2. Frontend (React + Vite)

En otra terminal:

```bash
cd frontend
npm install
npm run dev
```

Abre `http://localhost:5173` en tu navegador. El servidor de Vite redirige automáticamente `/api` y `/storage` hacia `http://127.0.0.1:8000`.

---

## Credenciales iniciales

| Rol | Correo | Contraseña | Acceso |
|---|---|---|---|
| **Organizador** | `organizador@example.com` | `password` | Panel global, tasas BCV/COP, reportes generales, cuentas, ventas y delivery |
| **Emprendedor** | `emprendedor@example.com` | `password` | POS (caja), inventario, ventas, delivery y reportes del stand |

También puedes acceder sin iniciar sesión al catálogo público en `http://localhost:5173/feria` o directamente al stand demo en `http://localhost:5173/stand/stand-demo-iw`.

---

## Verificación y pruebas

```bash
# Pruebas de la API (Laravel / PHPUnit)
cd api && php artisan test

# Verificación de tipos del Frontend (TypeScript)
cd frontend && npx tsc --noEmit
```

## Documentación adicional

- [`frontend/README.md`](frontend/README.md) — visión general, stack, rutas y arquitectura del frontend.
- [`api/routes/api.php`](api/routes/api.php) — listado completo y documentado de endpoints de la API.
- [`MAPA-BUSCAR.md`](MAPA-BUSCAR.md) — referencia técnica del mapa MapLibre GL JS usado en entregas/delivery.
