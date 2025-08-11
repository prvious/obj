<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreCredentialRequest;
use App\Http\Requests\UpdateCredentialRequest;
use App\Models\Credential;
use Inertia\Inertia;

class CredentialController extends Controller
{
    public function index()
    {
        return Inertia::render('credentials/index', [
            'credentials' => Credential::all(),
        ]);
    }

    public function create()
    {
        return Inertia::render('Credentials/Create');
    }

    public function store(StoreCredentialRequest $request)
    {
        \sleep(10);
        // Credential::create($request->validated());

        return redirect()->route('credentials.index')
            ->with('success', 'Credential created successfully.');
    }

    public function show(Credential $credential)
    {
        return Inertia::render('Credentials/Show', [
            'credential' => $credential,
        ]);
    }

    public function edit(Credential $credential)
    {
        return Inertia::render('Credentials/Edit', [
            'credential' => $credential,
        ]);
    }

    public function update(UpdateCredentialRequest $request, Credential $credential)
    {
        $credential->update($request->validated());

        return redirect()->route('credentials.index')
            ->with('success', 'Credential updated successfully.');
    }

    public function destroy(Credential $credential)
    {
        $credential->delete();

        return redirect()->route('credentials.index')
            ->with('success', 'Credential deleted successfully.');
    }
}
