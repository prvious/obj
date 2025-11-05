<div
    x-data="{ open: false }"
    class="bg-sidebar flex h-full w-full justify-center p-3">
    <livewire:sidebar />

    <main class="bg-background border-border basis-full rounded-3xl border"></main>

    <aside
        x-cloak
        class="animate-in bg-background shrink-0 transition-[width] duration-200 ease-in-out"
        x-bind:class="{
            'w-80 rounded-3xl border border-border ml-2': open,
            'w-0': ! open,
        }"></aside>
</div>
