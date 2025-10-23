<div
    x-cloak
    x-data="{ open: false }"
    class="bg-sidebar flex h-full w-full justify-center p-3">
    <aside class="mr-2 flex w-64 shrink-0 flex-col gap-2 p-4">
        <div class="flex items-center justify-start">
            <span class="mx-auto text-center text-xl font-semibold">OBJ</span>
        </div>

        <x-mog::separator />

        <div>
            {{-- List --}}
            <ul>
                @foreach ($this->buckets as $bucket)
                    <li>{{ $bucket->name }}</li>
                @endforeach
            </ul>
        </div>
    </aside>

    <main class="bg-background border-border basis-full rounded-3xl border"></main>

    <aside
        class="animate-in bg-background shrink-0 transition-[width] duration-200 ease-in-out"
        x-bind:class="{
            'w-80 rounded-3xl border border-border ml-2': open,
            'w-0': ! open,
        }"></aside>
</div>
