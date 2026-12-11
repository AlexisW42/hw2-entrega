<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\CategoryController;
use App\Http\Controllers\Api\DeliveryController;
use App\Http\Controllers\Api\ExchangeRateController;
use App\Http\Controllers\Api\ProductController;
use App\Http\Controllers\Api\ReportController;
use App\Http\Controllers\Api\RoleController;
use App\Http\Controllers\Api\SaleController;
use App\Http\Controllers\Api\StandController;
use App\Http\Controllers\Api\UserController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Autenticación JWT (prefijo: /api/auth)
|--------------------------------------------------------------------------
*/
Route::prefix('auth')->group(function () {
    // Registro de usuario.
    // POST /api/auth/register
    // Body JSON: { "name": "Ana", "email": "ana@example.com", "password": "password123", "role": "emprendedor" } ("role" opcional: "organizador" | "emprendedor")
    Route::post('/register', [AuthController::class, 'register']);

    // Inicio de sesión y obtención de JWT.
    // POST /api/auth/login
    // Body JSON: { "email": "organizador@example.com", "password": "password" }
    Route::post('/login', [AuthController::class, 'login']);

    Route::middleware('auth:api')->group(function () {
        // Perfil del usuario autenticado con sus roles.
        // GET /api/auth/me | Header: Authorization: Bearer <token>
        Route::get('/me', [AuthController::class, 'me']);

        // Cierra sesión e invalida el JWT actual.
        // POST /api/auth/logout | Header: Authorization: Bearer <token> | Sin body
        Route::post('/logout', [AuthController::class, 'logout']);

        // Renueva el JWT actual.
        // POST /api/auth/refresh | Header: Authorization: Bearer <token> | Sin body
        Route::post('/refresh', [AuthController::class, 'refresh']);
    });
});

/*
|--------------------------------------------------------------------------
| Roles (público)
|--------------------------------------------------------------------------
*/
// Lista roles disponibles o muestra uno por ID.
// GET /api/roles | GET /api/roles/{id}
Route::apiResource('roles', RoleController::class)->only(['index', 'show']);

/*
|--------------------------------------------------------------------------
| Categorías de Productos (lectura pública)
|--------------------------------------------------------------------------
*/
// Lista categorías o muestra una por ID.
// GET /api/categories | GET /api/categories/{id}
Route::apiResource('categories', CategoryController::class)->only(['index', 'show']);

/*
|--------------------------------------------------------------------------
| Stands y Catálogo Público / QR (público)
|--------------------------------------------------------------------------
*/
// Lista stands (paginado). Query opcional: ?only_active=1|0&user_id=2&per_page=15&page=1
// GET /api/stands?only_active=1&per_page=10&page=1
Route::get('/stands', [StandController::class, 'index']);

// Detalle de un stand por ID.
// GET /api/stands/{id}
Route::get('/stands/{stand}', [StandController::class, 'show']);

// Catálogo público de un stand para comprador por QR (por slug), con productos paginados.
// Query opcional: ?only_available=1&per_page=15&page=1
// GET /api/stands/stand-demo-iw/catalog?only_available=1&per_page=10&page=1
Route::get('/stands/{stand:slug}/catalog', [StandController::class, 'catalog']);

// Solicitud pública de delivery desde el catálogo de un stand.
// POST /api/stands/{stand:slug}/deliveries
// Body JSON: { "customer_name": "...", "customer_phone": "...", "address_text": "...", "latitude": 10.48, "longitude": -66.9, "notes": "...", "items": [{ "product_id": 1, "quantity": 2 }] }
Route::post('/stands/{stand:slug}/deliveries', [DeliveryController::class, 'storePublic']);

/*
|--------------------------------------------------------------------------
| Productos Públicos (público)
|--------------------------------------------------------------------------
*/
// Lista productos (paginado). Query opcional: ?stand_id=1&stand_slug=stand-demo-iw&only_active=1&only_available=1&per_page=15&page=1
// GET /api/products?stand_id=1&only_available=1&per_page=10&page=1
Route::get('/products', [ProductController::class, 'index']);

// Detalle de un producto por ID.
// GET /api/products/{id}
Route::get('/products/{product}', [ProductController::class, 'show']);

// Recibo público de una venta por su token único (para compartir por enlace).
// GET /api/receipts/{receipt_token}
Route::get('/receipts/{receipt_token}', [SaleController::class, 'receipt']);

/*
|--------------------------------------------------------------------------
| Tasa BCV (lectura pública)
|--------------------------------------------------------------------------
*/
// Obtiene la tasa BCV del día (si no existe hoy la detecta automáticamente). Query opcional: ?refresh=1 para forzar recarga
// GET /api/exchange-rate/today | GET /api/exchange-rate/today?refresh=1
Route::get('/exchange-rate/today', [ExchangeRateController::class, 'today']);

// Historial de tasas BCV registradas (más reciente primero).
// GET /api/exchange-rates
Route::get('/exchange-rates', [ExchangeRateController::class, 'index']);

/*
|--------------------------------------------------------------------------
| Gestión de Stand, Catálogo, Stock y Ventas (JWT + rol organizador o emprendedor)
| Header requerido: Authorization: Bearer <token>
|--------------------------------------------------------------------------
*/
Route::middleware(['auth:api', 'role:organizador,emprendedor'])->group(function () {
    // Crear stand -> POST /api/stands
    // Body JSON: { "name": "Mi Stand", "slug": "mi-stand" (opcional), "description": "...", "is_active": true }
    // Actualizar stand -> PUT /api/stands/{id} | Body JSON: { "name": "...", "is_active": false }
    // Eliminar stand -> DELETE /api/stands/{id}
    Route::apiResource('stands', StandController::class)->only(['store', 'update', 'destroy']);

    // Crear categoría -> POST /api/categories
    // Body JSON: { "name": "Artesanía", "slug": "artesania" (opcional), "description": "..." }
    Route::post('/categories', [CategoryController::class, 'store']);

    // Crear producto -> POST /api/products
    // Body JSON (admite category_id, varias imágenes en "images" y variaciones por color en "variants"):
    // {
    //   "stand_id": 1,
    //   "category_id": 1,
    //   "name": "Franela IW",
    //   "price_usd": 12.00,
    //   "images": ["https://.../img1.jpg", { "url": "https://.../img2.jpg", "alt": "Espalda", "is_primary": false }],
    //   "variants": [
    //     { "color_name": "Negro", "color_hex": "#000000", "stock": 10 },
    //     { "color_name": "Blanco", "color_hex": "#FFFFFF", "stock": 5, "price_usd": 13.00 }
    //   ]
    // }
    // Actualizar producto -> PUT /api/products/{id} (mismos campos opcionales)
    // Eliminar producto -> DELETE /api/products/{id}
    Route::apiResource('products', ProductController::class)->only(['store', 'update', 'destroy']);

    // Subir una o varias imágenes de producto (multipart/form-data: images[]).
    // POST /api/uploads/images -> Devuelve { "urls": ["/storage/products/..."] }
    Route::post('/uploads/images', [ProductController::class, 'uploadImages']);

    // Ajustar stock de un producto (o de una variación específica con "product_variant_id").
    // POST /api/products/{id}/stock
    // Body JSON: { "type": "in" | "out" | "adjustment", "quantity": 10, "product_variant_id": 2 (opcional), "reason": "Reposición" }
    Route::post('/products/{product}/stock', [ProductController::class, 'adjustStock']);

    // Historial de movimientos de stock de un producto.
    // GET /api/products/{id}/stock-movements
    Route::get('/products/{product}/stock-movements', [ProductController::class, 'stockMovements']);

    // Verificar en tiempo real si una referencia de pago móvil ya fue usada.
    // GET /api/payments/check-pago-movil?reference=123456
    Route::get('/payments/check-pago-movil', [SaleController::class, 'checkPagoMovilReference']);

    // Listar ventas (paginado) -> GET /api/sales?stand_id=1&date=2026-12-11&per_page=15&page=1 (emprendedor ve solo sus stands; organizador ve todos)
    // Detalle de venta -> GET /api/sales/{id}
    // Registrar venta -> POST /api/sales
    // Body JSON:
    // {
    //   "stand_id": 1,
    //   "client_sale_id": "uuid-opcional-para-offline",
    //   "items": [{ "product_id": 1, "quantity": 2 }],
    //   "payments": [
    //     { "method": "divisas", "currency": "USD", "amount": 10.00 },
    //     { "method": "efectivo", "currency": "COP", "amount": 8400.00 },
    //     { "method": "pago_movil", "currency": "BS", "amount": 500.00, "reference": "123456" }
    //   ],
    //   "change_currency": "BS",   // opcional: "BS" | "USD" | "COP" | "MIXTO"
    //   "change_usd": 2.00,        // opcional: monto del vuelto en USD
    //   "change_cop": 4200.00      // opcional: monto del vuelto en COP (el resto se calcula en Bs)
    // }
    Route::apiResource('sales', SaleController::class)->only(['index', 'store', 'show']);

    // Reporte de ventas por stand filtrable por periodo (day | week | month) y fecha ancla.
    // GET /api/reports/stand/{stand}?period=day|week|month&date=2026-12-11
    Route::get('/reports/stand/{stand}', [ReportController::class, 'stand']);

    // Gestión de pedidos de delivery (listar, registrar manualmente, cambiar estado por_enviar/enviado, eliminar).
    // GET /api/deliveries?stand_id=1&status=por_enviar|enviado&per_page=15
    // POST /api/deliveries | PATCH /api/deliveries/{id}/status | DELETE /api/deliveries/{id}
    Route::get('/deliveries', [DeliveryController::class, 'index']);
    Route::post('/deliveries', [DeliveryController::class, 'store']);
    Route::patch('/deliveries/{delivery}/status', [DeliveryController::class, 'updateStatus']);
    Route::delete('/deliveries/{delivery}', [DeliveryController::class, 'destroy']);
});

/*
|--------------------------------------------------------------------------
| Administración del Organizador (JWT + rol organizador)
| Header requerido: Authorization: Bearer <token>
|--------------------------------------------------------------------------
*/
Route::middleware(['auth:api', 'role:organizador'])->group(function () {
    // Configurar o actualizar manualmente las tasas BCV (Bs) y COP para hoy (o una fecha específica).
    // POST /api/exchange-rates
    // Body JSON: { "rate": 939.3233, "rate_cop": 4200.00, "effective_date": "2026-12-11" (opcional), "source": "bcv" (opcional) }
    Route::post('/exchange-rates', [ExchangeRateController::class, 'store']);

    // Forzar sincronización automática desde BCV (o respaldo DolarAPI) para hoy.
    // POST /api/exchange-rates/sync | Sin body
    Route::post('/exchange-rates/sync', [ExchangeRateController::class, 'sync']);

    // Actualizar o eliminar categorías (solo organizador).
    // PUT /api/categories/{id} | DELETE /api/categories/{id}
    Route::apiResource('categories', CategoryController::class)->only(['update', 'destroy']);

    // Reporte general de toda la feria para el organizador (period: day | week | month).
    // GET /api/reports/general?period=day|week|month&date=2026-12-11&stand_id=1 (stand_id opcional)
    Route::get('/reports/general', [ReportController::class, 'general']);

    // CRUD de usuarios (solo organizador).
    // GET /api/users | GET /api/users/{id} | DELETE /api/users/{id}
    // POST /api/users -> Body JSON: { "name": "...", "email": "...", "password": "...", "roles": ["emprendedor"] }
    // PUT /api/users/{id} -> Body JSON: { "name": "...", "roles": ["organizador"] }
    Route::apiResource('users', UserController::class);
});
