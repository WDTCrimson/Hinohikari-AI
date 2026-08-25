<?php

namespace App\Http\Requests\ShipAiConsole;

use Illuminate\Foundation\Http\FormRequest;

class VoiceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return true;
    }

    /**
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return [
            'text' => ['required', 'string', 'max:5000'],
        ];
    }
}
