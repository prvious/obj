<ul class="flex flex-col gap-px overflow-auto p-4">
    @forelse ($this->buckets as $bucket)
        <li class="flex items-center">
            <p class="text-xs font-medium">{{ $bucket['name'] }}</p>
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
