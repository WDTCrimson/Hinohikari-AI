<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

use function Laravel\Prompts\confirm;
use function Laravel\Prompts\password;
use function Laravel\Prompts\text;

#[Signature('pilot:create
    {--name= : Login name / callsign (used to sign in)}
    {--email= : Email address}
    {--password= : Password (leave blank to generate one)}
    {--role= : Optional role/class flavor for HINOHIKARI, e.g. "Vesk gunner"}
    {--notes= : Optional flavor notes for HINOHIKARI}')]
#[Description('Create a login for a party member so they can talk to HINOHIKARI')]
class CreatePilotAccount extends Command
{
    public function handle(): int
    {
        $name = $this->option('name') ?: text(
            label: 'What should they log in as? (this is also what shows up in the console)',
            required: true,
            validate: fn (string $value) => $this->validateField('name', $value, [
                'required', 'string', 'max:255', Rule::unique(User::class, 'name'),
            ]),
        );

        $email = $this->option('email') ?: text(
            label: 'Email address',
            required: true,
            validate: fn (string $value) => $this->validateField('email', $value, [
                'required', 'string', 'email', Rule::unique(User::class, 'email'),
            ]),
        );

        $plainPassword = $this->option('password');

        if (! $plainPassword) {
            $plainPassword = confirm('Generate a random password for them?', default: true)
                ? Str::password(12)
                : password(
                    label: 'Password',
                    required: true,
                    validate: fn (string $value) => $this->validateField('password', $value, ['required', 'string', Password::default()]),
                );
        }

        $role = $this->option('role') ?: text(label: 'Role (optional, shown to HINOHIKARI)', required: false);
        $notes = $this->option('notes') ?: text(label: 'Flavor notes for HINOHIKARI (optional)', required: false);

        $validator = Validator::make(
            ['name' => $name, 'email' => $email, 'password' => $plainPassword],
            [
                'name' => ['required', 'string', 'max:255', Rule::unique(User::class, 'name')],
                'email' => ['required', 'string', 'email', Rule::unique(User::class, 'email')],
                'password' => ['required', 'string', Password::default()],
            ],
        );

        if ($validator->fails()) {
            $this->components->error('Could not create the account:');

            foreach ($validator->errors()->all() as $message) {
                $this->components->bulletList([$message]);
            }

            return self::FAILURE;
        }

        $user = User::create([
            'name' => $name,
            'email' => $email,
            'password' => Hash::make($plainPassword),
            'email_verified_at' => now(),
        ]);

        if ($role || $notes) {
            $user->pilotProfile()->create([
                'callsign' => $name,
                'role' => $role ?: null,
                'notes' => $notes ?: null,
            ]);
        }

        $this->newLine();
        $this->components->info("Pilot account created for {$name}.");
        $this->components->twoColumnDetail('Login name', $name);
        $this->components->twoColumnDetail('Email', $email);
        $this->components->twoColumnDetail('Password', $plainPassword);
        $this->newLine();
        $this->components->warn('Share the password securely — it will not be shown again.');

        return self::SUCCESS;
    }

    /**
     * @param  array<int, mixed>  $rules
     */
    private function validateField(string $field, string $value, array $rules): ?string
    {
        $validator = Validator::make([$field => $value], [$field => $rules]);

        return $validator->fails() ? $validator->errors()->first($field) : null;
    }
}
