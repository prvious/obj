<ul class="flex flex-col gap-px overflow-auto p-4">
    @forelse ($this->buckets as $bucket)
        <li
            wire:key="bucket-{{ $bucket['name'] }}"
            {{ when($this->activeBucket === $bucket['name'], 'data-active') }}
            role="button"
            wire:click="selectBucket({{ json_encode($bucket['name']) }})"
            class="hover:bg-accent data-active:bg-accent flex cursor-pointer items-center justify-between rounded-md p-2 transition-colors">
            <p class="text-xs font-medium">{{ $bucket['name'] }}</p>

            @if ($this->activeBucket === $bucket['name'])
                <svg
                    class="text-primary h-4 w-4 shrink-0"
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
