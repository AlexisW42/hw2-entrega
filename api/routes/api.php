<?php

use App\Http\Controllers\Api\AuthController;
use App\Http\Controllers\Api\ProductController;
use App\Http\Controllers\Api\RoleController;
use App\Http\Controllers\Api\StandController;
use App\Http\Controllers\Api\UserController;
use Illuminate\Support\Facades\Route;

Route::prefix('auth')->group(function () {
    Route::post('/register', [AuthController::class, 'register']);
    Route::post('/login', [AuthController::class, 'login']);

    Route::middleware('auth:api')->group(function () {
        Route::get('/me', [AuthController::class, 'me']);
        Route::post('/logout', [AuthController::class, 'logout']);
        Route::post('/refresh', [AuthController::class, 'refresh']);
    });
});

Route::apiResource('roles', RoleController::class)->only(['index', 'show']);

Route::get('/stands', [StandController::class, 'index']);
Route::get('/stands/{stand}', [StandController::class, 'show']);
Route::get('/stands/{stand:slug}/catalog', [StandController::class, 'catalog']);

Route::get('/products', [ProductController::class, 'index']);
Route::get('/products/{product}', [ProductController::class, 'show']);

Route::middleware(['auth:api', 'role:organizador,emprendedor'])->group(function () {
    Route::apiResource('stands', StandController::class)->only(['store', 'update', 'destroy']);
    Route::apiResource('products', ProductController::class)->only(['store', 'update', 'destroy']);
    Route::post('/products/{product}/stock', [ProductController::class, 'adjustStock']);
    Route::get('/products/{product}/stock-movements', [ProductController::class, 'stockMovements']);
});

Route::middleware(['auth:api', 'role:organizador'])->group(function () {
    Route::apiResource('users', UserController::class);
});
