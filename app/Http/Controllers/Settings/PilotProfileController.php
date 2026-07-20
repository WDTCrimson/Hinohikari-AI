<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Http\Requests\Settings\PilotProfileUpdateRequest;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class PilotProfileController extends Controller
{
    /**
     * Show the user's ship profile settings page.
     */
    public function edit(Request $request): Response
    {
        $profile = $request->user()->pilotProfile;

        return Inertia::render('settings/pilot-profile', [
            'pilotProfile' => $profile ? [
                'callsign' => $profile->callsign,
                'role' => $profile->role,
                'notes' => $profile->notes,
            ] : null,
        ]);
    }

    /**
     * Update the user's ship profile.
     */
    public function update(PilotProfileUpdateRequest $request): RedirectResponse
    {
        $request->user()->pilotProfile()->updateOrCreate(
            ['user_id' => $request->user()->id],
            $request->validated(),
        );

        Inertia::flash('toast', ['type' => 'success', 'message' => __('Ship profile updated.')]);

        return to_route('pilot-profile.edit');
    }
}
