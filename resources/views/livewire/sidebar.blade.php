<aside class="mr-2 flex h-full w-52 shrink-0 flex-col gap-2 lg:w-64">
    <div class="flex items-center justify-start px-4 pt-4">
        <span class="mx-auto text-center text-xl font-semibold">OBJ</span>
    </div>

    <x-mog::separator class="px-4" />

    @if ($this->activeCredential)
        <div class="mb-3 px-4">
            <x-mog::select wire:change="switchRegion($event.target.value)">
                @foreach ($this->regions as $region)
                    <option
                        wire:key="region-{{ $region }}"
                        value="{{ $region }}"
                        @selected($this->activeRegion === $region)>
                        {{ $region }}
                    </option>
                @endforeach
            </x-mog::select>
        </div>
    @endif

    <div class="flex-1 overflow-auto rounded-sm">
        <livewire:buckets />
    </div>

    <div class="mt-auto px-4">
        <x-mog::separator />

        <x-mog::popover class="mt-2">
            <x-slot:trigger>
                <div class="hover:bg-accent flex cursor-pointer items-center gap-3 rounded-md p-0.5">
                    @if ($this->activeCredential)
                        <x-mog::avatar>
                            <x-slot:initials class="text-sm">
                                {{ $this->activeCredential->initials }}
                            </x-slot>
                        </x-mog::avatar>

                        <div class="min-w-0 flex-1">
                            <p class="truncate text-sm font-medium">{{ $this->activeCredential->name }}</p>
                            <p class="text-muted-foreground truncate text-xs">{{ $this->activeCredential->region }}</p>
                        </div>
                    @else
                        <x-mog::avatar>
                            <x-slot:initials class="text-sm">--</x-slot>
                        </x-mog::avatar>

                        <div class="min-w-0 flex-1">
                            <p class="truncate text-sm font-medium">No Account Selected</p>
                            <p class="text-muted-foreground truncate text-xs">Select an account to continue</p>
                        </div>
                    @endif
                    <svg
                        class="text-muted-foreground h-4 w-4"
                        fill="none"
                        stroke="currentColor"
                        viewBox="0 0 24 24">
                        <path
                            stroke-linecap="round"
                            stroke-linejoin="round"
                            stroke-width="2"
                            d="M8 9l4-4 4 4m0 6l-4 4-4-4" />
                    </svg>
                </div>
            </x-slot>

            <x-slot:content class="w-64 overflow-hidden">
                <div class="grid gap-2">
                    <div class="flex flex-col gap-1">
                        <h4 class="text-sm leading-none font-medium">Switch Account</h4>
                        <p class="text-muted-foreground text-xs">Select a different credential to use</p>
                    </div>

                    <x-mog::separator class="" />

                    <div class="flex flex-col gap-1">
                        @foreach ($this->credentials as $credential)
                            <div
                                {{ when($this->activeCredential && $credential->id === $this->activeCredential->id, 'data-active') }}
                                role="button"
                                wire:click="switchAccount('{{ $credential->id }}')"
                                wire:key="credential-{{ $credential->id }}"
                                class="hover:bg-accent data-active:bg-accent flex cursor-pointer items-center gap-3 rounded-md p-1">
                                <x-mog::avatar>
                                    <x-slot:initials class="text-sm">
                                        {{ $credential->initials }}
                                    </x-slot>
                                </x-mog::avatar>

                                <div class="flex flex-col gap-1">
                                    <p class="text-xs font-medium text-ellipsis">{{ $credential->name }}</p>
                                    <p class="text-muted-foreground text-2xs">{{ $credential->region }}</p>
                                </div>

                                @if ($this->activeCredential && $credential->id === $this->activeCredential->id)
                                    <svg
                                        class="text-primary h-4 w-4"
                                        fill="none"
                                        stroke="currentColor"
                                        viewBox="0 0 24 24">
                                        <path
                                            stroke-linecap="round"
                                            stroke-linejoin="round"
                                            stroke-width="2"
                                            d="M5 13l4 4L19 7" />
                                    </svg>
                                @endif
                            </div>
                        @endforeach
                    </div>

                    @if ($this->activeCredential)
                        <x-mog::separator class="" />

                        <div class="flex flex-col gap-1">
                            <div
                                role="button"
                                wire:click="clearCredential"
                                class="hover:bg-accent hover:text-destructive flex cursor-pointer items-center gap-3 rounded-md p-1">
                                <svg
                                    class="h-4 w-4"
                                    fill="none"
                                    stroke="currentColor"
                                    viewBox="0 0 24 24">
                                    <path
                                        stroke-linecap="round"
                                        stroke-linejoin="round"
                                        stroke-width="2"
                                        d="M6 18L18 6M6 6l12 12" />
                                </svg>

                                <div class="flex flex-col gap-1">
                                    <p class="text-xs font-medium">Clear Selection</p>
                                    <p class="text-muted-foreground text-2xs">Remove active account</p>
                                </div>
                            </div>
                        </div>
                    @endif
                </div>
            </x-slot>
        </x-mog::popover>
    </div>
</aside>
