<div class="flex h-full flex-col">
    <!-- Objects List -->
    <div class="flex-1 overflow-auto">
        <div class="grid gap-1">
            @forelse ($this->objects as $object)
                <div
                    class="hover:bg-accent {{ $object['is_folder'] ? 'cursor-pointer' : '' }} flex items-center gap-3 rounded-lg p-3 transition-colors"
                    @if ($object['is_folder']) wire:click="navigateToFolder('{{ $object['prefix'] }}')" @endif>
                    <div class="shrink-0">
                        @svg($this->getFileIcon($object['name'], $object['is_folder']), 'h-5 w-5 '.($object['is_folder'] ? 'text-blue-500' : 'text-muted-foreground'))
                    </div>

                    <div class="min-w-0 flex-1">
                        <p class="truncate font-medium">{{ $object['name'] }}</p>
                        @if (! $object['is_folder'])
                            <p class="text-muted-foreground truncate text-xs">{{ $object['key'] }}</p>
                        @endif
                    </div>

                    <!-- Metadata -->
                    @if (! $object['is_folder'])
                        <div class="hidden shrink-0 text-right sm:block">
                            <p class="text-muted-foreground text-sm">{{ Number::fileSize($object['size']) }}</p>
                            <p class="text-muted-foreground text-xs">
                                {{ $object['last_modified'] ? \Carbon\Carbon::parse($object['last_modified'])->diffForHumans() : '' }}
                            </p>
                        </div>

                        <!-- Actions -->
                        <div class="shrink-0">
                            <button class="hover:bg-accent-foreground/10 rounded p-1 transition-colors">
                                @svg('lucide-more-horizontal', 'h-4 w-4')
                            </button>
                        </div>
                    @endif
                </div>
            @empty
                <!-- Empty State -->
                <div class="flex flex-col items-center justify-center py-12 text-center">
                    <div class="bg-muted mb-4 rounded-full p-3">
                        @svg('lucide-folder-open', 'text-muted-foreground h-6 w-6')
                    </div>
                    <h3 class="mb-1 font-medium">This folder is empty</h3>
                    <p class="text-muted-foreground text-sm">There are no files or folders in this location.</p>
                </div>
            @endforelse

            @if ($this->objects->isNotEmpty() && $this->objects->hasPages())
                <x-mog::pagination :paginator="$this->objects" />
            @endif
        </div>
    </div>
</div>
