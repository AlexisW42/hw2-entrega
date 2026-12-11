# Roles y permisos

## Resumen

| Actor | Autenticación | Alcance de datos |
|---|---|---|
| **Emprendedor** | Login demo | Solo su propio stand (`standId`) |
| **Organizador** | Login demo | Toda la feria (todos los stands) |
| **Comprador** | Sin login | Catálogo público de cada stand |

---

## Emprendedor

Dueño o vendedor de un stand. En la app entra con un perfil demo asociado a un `standId`.

**Puede:**
- Ver y editar el catálogo de **su** stand (nombre, descripción, precio base en USD, stock, alerta de stock bajo, visibilidad).
- Operar el punto de venta: agregar productos, validar stock, cobrar en Bs/$ y calcular vuelto mixto.
- Registrar pagos por **efectivo**, **pago móvil** o **divisas**, con referencia, banco y teléfono cuando aplica.
- Recibir alertas **no bloqueantes** de pagos móviles repetidos.
- Ver su **reporte diario** (ventas, ingresos por moneda/método, vueltos, inventario al cierre).
- Operar **sin conexión** y ver el estado de sincronización de sus ventas.
- Descargar el **QR** del catálogo público de su stand.

**No puede:** ver datos de otros stands ni administrar la tasa del día.

> Aislamiento: todas las consultas del emprendedor filtran por `standId` (`db.products.where('standId')`, `db.sales.where('standId')`). El guard `RequireRole` impide entrar a rutas de organizador.

---

## Organizador

Administrador de la feria.

**Puede:**
- Ver el **panel general**: stands, ventas netas, transacciones, unidades, pendientes y conflictos.
- **Definir/actualizar la tasa del día** (Bs por USD), aplicable a nuevas ventas y referencias de precio.
- Ver el **reporte consolidado** con comparativa por stand, ticket promedio, métodos de pago, monedas y control de cierres.
- Supervisar el **estado de sincronización** por stand y resolver conflictos de stock (marcar una venta como resuelta).
- Disparar la sincronización manual.

**No puede:** editar el catálogo privado de un stand (cada emprendedor gestiona el suyo).

---

## Comprador

Visitante de la feria. No inicia sesión.

**Puede:**
- Entrar al catálogo general (`/feria`) o escanear el QR de un stand (`/stand/:qrCode`).
- Consultar **disponibilidad** y **precios de referencia** en Bs y $ según la tasa del día.
- Ver productos agotados o con pocas unidades.

**No puede:** comprar desde la app ni ver datos internos. La compra física se realiza en el stand.

---

## Matriz de capacidades

| Capacidad | Emprendedor | Organizador | Comprador |
|---|:---:|:---:|:---:|
| Gestionar catálogo propio | ✅ | — | — |
| Ver catálogo público | ✅ | ✅ | ✅ |
| Operar caja / cobrar | ✅ (su stand) | — | — |
| Editar tasa del día | — | ✅ | — |
| Reporte por stand | ✅ (su stand) | ✅ (todos) | — |
| Reporte consolidado | — | ✅ | — |
| Detección de pagos repetidos | ✅ | — | — |
| Resolver conflictos de sync | ✅ (reintentar) | ✅ | — |

---

## Cuentas demo

Definidas en `src/domain/seed.ts` (`DEMO_USERS`):

- Ana Rojas → `s-cafe` (Café Andino)
- Luis Paredes → `s-dulce` (Dulce Tropa)
- María Silva → `s-tech` (TecnoExpress)
- José León → `s-arte` (Arte Manos)
- Carlos Méndez → organizador
