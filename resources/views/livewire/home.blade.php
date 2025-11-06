<div class="h-full p-6">
    @if ($this->activeBucket)
        <div class="h-full">
            <livewire:object-explorer />
        </div>
    @else
        <div class="flex h-full items-center justify-center">
            <div class="text-center">
                <div class="bg-muted mb-4 rounded-full p-4">
                    @svg('lucide-folder', 'text-muted-foreground h-8 w-8')
                </div>
                <h2 class="mb-2 text-xl font-semibold">Select a Bucket</h2>
                <p class="text-muted-foreground">Choose a bucket from the sidebar to explore its contents.</p>
            </div>
        </div>
    @endif
</div>
