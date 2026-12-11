<?php

namespace Database\Seeders;

use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Seeder;

class UserSeeder extends Seeder
{
    /**
     * Run the database seeds.
     */
    public function run(): void
    {
        $users = [
            [
                'name' => 'Organizador Inicial',
                'email' => 'organizador@example.com',
                'password' => 'password',
                'role' => Role::ORGANIZADOR,
            ],
            [
                'name' => 'Emprendedor Inicial',
                'email' => 'emprendedor@example.com',
                'password' => 'password',
                'role' => Role::EMPRENDEDOR,
            ],
        ];

        foreach ($users as $data) {
            $user = User::firstOrCreate(
                ['email' => $data['email']],
                [
                    'name' => $data['name'],
                    'password' => $data['password'],
                    'email_verified_at' => now(),
                ]
            );

            $user->assignRole($data['role']);
        }
    }
}
