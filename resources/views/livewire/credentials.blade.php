<div class="flex flex-col gap-4 h-dvh items-center justify-center">
    <div class="flex items-center justify-center w-full md:w-96">
        <h2 class="text-3xl font-bold">Credentials</h2>
    </div>

    <div class="flex flex-col h-full ring-2 ring-border/50 shrink-0 border md:h-120 w-full md:w-96 md:rounded-2xl md:shadow-lg scroll-smooth">
        <div class="p-3 w-full flex-1 overflow-y-auto">
            <div class="space-y-2">
                @forelse ($this->credentials as $credential)
                    <div
                        class="p-3 border rounded-md cursor-pointer hover:bg-accent hover:border-accent-foreground/20 transition-colors"
                        wire:click="select('{{ $credential->id }}')"
                        >
                            <div class="flex items-center justify-between">
                                <h3 class="font-medium text-sm">
                                    {{ $credential->name }}
                                </h3>

                                <x-mog::button size="icon" variant="destructive" wire:click.stop="delete('{{ $credential->id }}')">
                                    @svg('lucide-trash')
                                </x-mog::button>
                            </div>
                            <p class="text-xs text-muted-foreground">
                                Bucket:
                                <span class="italic">
                                    {{ $credential->default_bucket ?: 'None' }}
                                </span>
                            </p>
                        </div>
                @empty
                    <div class="flex flex-col items-center justify-center py-12 text-center">
                        <div class="rounded-full bg-muted p-3 mb-4">
                            <svg class="h-6 w-6 text-muted-foreground" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 6v6m0 0v6m0-6h6m-6 0H6"/>
                            </svg>
                        </div>
                        <h3 class="text-sm font-medium text-foreground mb-1">
                            No credentials yet
                        </h3>
                        <p class="text-xs text-muted-foreground mb-4">
                            Add your first AWS credential to get started
                        </p>
                    </div>
                @endforelse
            </div>
        </div>

        <div class="px-3 pb-3 *:w-full">
            <x-mog::dialog side="right">
                <x-slot:trigger class="w-full">
                    <x-mog::button class='w-full'>
                        <span>@svg('lucide-plus')</span>
                        <span>Add Credential</span>
                    </x-mog::button>
                </x-slot>

                <x-slot:header class="gap-4 mt-2">
                    <x-slot:title class="mx-auto text-3xl flex flex-col gap-3">
                        <span>Add New Credential</span>
                        <span class="text-xs text-muted-foreground">Add your AWS credentials to access S3 buckets.</span>
                    </x-slot>
                </x-slot>

                <x-slot:content>
                    <form id="credentials-form" wire:submit="save" class="grid flex-1 auto-rows-min gap-6 px-10 py-4 my-8">
                        <div class="grid gap-3">
                            <x-mog::input
                                wire:model="form.name"
                                placeholder="Account Name. eg: work-account" />

                            <x-mog::error key="form.name" />
                        </div>

                        <div class="grid gap-3">
                            <x-mog::input
                                wire:model="form.access_key_id"
                                placeholder="Enter AWS Access Key ID" />

                            <x-mog::error key="form.access_key_id" />
                        </div>

                        <div class="grid gap-3">
                            <x-mog::input
                                type="password"
                                wire:model="form.secret_access_key"
                                placeholder="Enter AWS Secret Access Key" />

                            <x-mog::error key="form.secret_access_key" />
                        </div>

                        <div class="grid gap-3">
                            <x-mog::select wire:model="form.region">
                                @foreach ($this->regions as $region)
                                    <option wire:key="region-{{ $region }}" value="{{ $region }}">{{ $region }}</option>
                                @endforeach
                            </x-mog::select>

                            <x-mog::error key="form.region" />
                        </div>

                        <div class="grid gap-3">
                            <x-mog::input
                                wire:model="form.default_bucket"
                                placeholder="Enter default bucket name" />

                            <x-mog::error key="form.default_bucket" />
                        </div>
                    </form>
                </x-slot>

                <x-slot:footer>
                    <x-slot:action>
                        <x-mog::button form="credentials-form" wire:target="save">
                            Create
                        </x-mog::button>
                    </x-slot>

                    <x-slot:cancel>
                        <x-mog::button
                            variant="outline"
                            x-on:click="close()">
                            Cancel
                        </x-mog::button>
                    </x-slot>
                </x-slot>
            </x-mog::slide-over>
        </div>
    </div>
</div>
