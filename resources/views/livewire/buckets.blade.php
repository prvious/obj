<div>
    <ul
        wire:poll.120s
        class="flex flex-col gap-0 overflow-auto px-4 pt-2 pb-4">
        @forelse ($this->buckets as $i => $bucket)
            <li
                wire:key="bucket-{{ $bucket['name'] }}-{{ $i }}"
                role="button"
                class="hover:bg-accent data-active:bg-accent rounded-sm transition-colors"
                {{ when($this->activeBucket === $bucket['name'], 'data-active') }}>
                <button
                    wire:click="selectBucket('{{ $bucket['name'] }}')"
                    class="flex w-full cursor-pointer items-center justify-between px-2 py-px">
                    <p class="text-2xs text-start font-medium">{{ $bucket['name'] }}</p>

                    @if ($this->activeBucket === $bucket['name'])
                        @svg('lucide-check', 'size-3')
                    @endif
                </button>
            </li>

            @if (! $loop->last)
                <li>
                    <x-mog::separator />
                </li>
            @endif
        @empty
            <li class="text-muted-foreground rounded-md border p-4 text-center text-sm">No S3 buckets found.</li>
        @endforelse
    </ul>
</div>
