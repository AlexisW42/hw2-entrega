<?php

namespace Tests\Feature;

use App\Models\Role;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class UserRoleTest extends TestCase
{
    use RefreshDatabase;

    public function test_seeders_create_initial_roles_and_users(): void
    {
        $this->seed(DatabaseSeeder::class);

        $this->assertDatabaseHas('roles', ['name' => Role::ORGANIZADOR]);
        $this->assertDatabaseHas('roles', ['name' => Role::EMPRENDEDOR]);

        $organizador = User::where('email', 'organizador@example.com')->first();
        $emprendedor = User::where('email', 'emprendedor@example.com')->first();

        $this->assertNotNull($organizador);
        $this->assertNotNull($emprendedor);
        $this->assertTrue($organizador->hasRole(Role::ORGANIZADOR));
        $this->assertTrue($emprendedor->hasRole(Role::EMPRENDEDOR));
    }

    public function test_can_list_roles_via_api(): void
    {
        $this->seed(DatabaseSeeder::class);

        $response = $this->getJson('/api/roles');

        $response->assertOk()
            ->assertJsonCount(2)
            ->assertJsonFragment(['name' => Role::ORGANIZADOR])
            ->assertJsonFragment(['name' => Role::EMPRENDEDOR]);
    }

    public function test_can_create_update_and_delete_user_with_roles_via_api(): void
    {
        $this->seed(DatabaseSeeder::class);

        $organizador = User::where('email', 'organizador@example.com')->firstOrFail();
        $token = auth('api')->login($organizador);

        $createResponse = $this->withToken($token)->postJson('/api/users', [
            'name' => 'Nuevo Emprendedor',
            'email' => 'nuevo@example.com',
            'password' => 'secret1234',
            'roles' => [Role::EMPRENDEDOR],
        ]);

        $createResponse->assertCreated()
            ->assertJsonPath('email', 'nuevo@example.com')
            ->assertJsonPath('roles.0.name', Role::EMPRENDEDOR)
            ->assertJsonMissingPath('password');

        $userId = $createResponse->json('id');

        $updateResponse = $this->withToken($token)->putJson("/api/users/{$userId}", [
            'name' => 'Nuevo Organizador',
            'roles' => [Role::ORGANIZADOR],
        ]);

        $updateResponse->assertOk()
            ->assertJsonPath('name', 'Nuevo Organizador')
            ->assertJsonPath('roles.0.name', Role::ORGANIZADOR);

        $this->withToken($token)->deleteJson("/api/users/{$userId}")
            ->assertNoContent();

        $this->assertDatabaseMissing('users', ['id' => $userId]);
    }
}
