<?php

namespace App\Http\Requests\ShipAiConsole;

use Illuminate\Foundation\Http\FormRequest;

class ChatRequest extends FormRequest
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
            'shipName' => ['required', 'string', 'max:60'],
            'aiName' => ['required', 'string', 'max:60'],
            'pilotName' => ['required', 'string', 'max:60'],
            'messages' => ['required', 'array', 'min:1', 'max:40'],
            'messages.*.role' => ['required', 'string', 'in:user,assistant'],
            'messages.*.content' => ['required', 'string', 'max:2000'],
        ];
    }
}
