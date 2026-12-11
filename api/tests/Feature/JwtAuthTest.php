<?php

namespace Tests\Feature;

use App\Models\Role;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class JwtAuthTest extends TestCase
{
    use RefreshDatabase;

    public function test_user_can_register_and_receive_jwt_with_role(): void
    {
        $this->seed(DatabaseSeeder::class);

        $response = $this->postJson('/api/auth/register', [
            'name' => 'Emprendedor React',
            'email' => 'react@example.com',
            'password' => 'password123',
        ]);

        $response->assertCreated()
            ->assertJsonStructure([
                'access_token',
                'token_type',
                'expires_in',
                'user' => ['id', 'name', 'email', 'roles'],
            ])
            ->assertJsonPath('token_type', 'bearer')
            ->assertJsonPath('user.roles.0.name', Role::EMPRENDEDOR);

        $token = $response->json('access_token');
        $payload = json_decode(base64_decode(strtr(explode('.', $token)[1], '-_', '+/')), true);
        $this->assertSame([Role::EMPRENDEDOR], $payload['roles']);
    }

    public function test_user_can_login_fetch_me_refresh_and_logout(): void
    {
        $this->seed(DatabaseSeeder::class);

        $loginResponse = $this->postJson('/api/auth/login', [
            'email' => 'organizador@example.com',
            'password' => 'password',
        ]);

        $loginResponse->assertOk()
            ->assertJsonPath('user.email', 'organizador@example.com')
            ->assertJsonPath('user.roles.0.name', Role::ORGANIZADOR);

        $token = $loginResponse->json('access_token');

        $this->withToken($token)->getJson('/api/auth/me')
            ->assertOk()
            ->assertJsonPath('email', 'organizador@example.com')
            ->assertJsonPath('roles.0.name', Role::ORGANIZADOR);

        $refreshResponse = $this->withToken($token)->postJson('/api/auth/refresh');
        $refreshResponse->assertOk()
            ->assertJsonStructure(['access_token', 'token_type', 'expires_in', 'user']);

        $newToken = $refreshResponse->json('access_token');

        $this->app['tymon.jwt']->unsetToken();
        $this->app['auth']->forgetGuards();

        $this->withToken($newToken)->postJson('/api/auth/logout')
            ->assertOk();

        $this->app['tymon.jwt']->unsetToken();
        $this->app['auth']->forgetGuards();

        $this->withToken($newToken)->getJson('/api/auth/me')
            ->assertUnauthorized();
    }

    public function test_role_middleware_restricts_users_endpoint_to_organizador(): void
    {
        $this->seed(DatabaseSeeder::class);

        $this->getJson('/api/users')->assertUnauthorized();

        $emprendedorToken = $this->postJson('/api/auth/login', [
            'email' => 'emprendedor@example.com',
            'password' => 'password',
        ])->json('access_token');

        $this->withToken($emprendedorToken)->getJson('/api/users')
            ->assertForbidden();

        $organizadorToken = $this->postJson('/api/auth/login', [
            'email' => 'organizador@example.com',
            'password' => 'password',
        ])->json('access_token');

        $this->withToken($organizadorToken)->getJson('/api/users')
            ->assertOk();
    }
}
