<div class="space-y-8">
    <div class="space-y-4">
        <h3 class="text-lg font-semibold">Toast Examples</h3>
        <div class="flex flex-wrap gap-3">
            <x-mog::button x-on:click="$toast.success('Success!', 'Your action was completed successfully.')">Success Toast</x-mog::button>
            <x-mog::button
                variant="destructive"
                x-on:click="$toast.error('Error!', 'Something went wrong. Please try again.')">
                Error Toast
            </x-mog::button>
            <x-mog::button
                variant="outline"
                x-on:click="$toast.warning('Warning!', 'Please check your input before proceeding.')">
                Warning Toast
            </x-mog::button>
            <x-mog::button
                variant="secondary"
                x-on:click="$toast.info('Info', 'Here&#39;s some helpful information.')">
                Info Toast
            </x-mog::button>
            <x-mog::button
                variant="ghost"
                x-on:click="$toast.loading('Loading...', 'Please wait while we process your request.')">
                Loading Toast
            </x-mog::button>
            <x-mog::button
                variant="outline"
                x-on:click="$toast.add('default', 'Custom Toast', 'This is a custom toast with an action.', 6000, { label: 'Undo', onClick: 'alert(&#39;Undo clicked!&#39;)' })">
                Toast with Action
            </x-mog::button>
            <x-mog::button
                variant="outline"
                x-on:click="
                    $toast.promise(new Promise((resolve, reject) => {
                        setTimeout(() => Math.random() > 0.5 ? resolve('Success!') : reject('Failed!'), 2000);
                    }), {
                        loading: { title: 'Processing...', description: 'Please wait' },
                        success: 'Operation completed!',
                        error: 'Operation failed!'
                    });
                ">
                Promise Toast
            </x-mog::button>
            <x-mog::button
                variant="destructive"
                x-on:click="$toast.dismissAll()">
                Dismiss All
            </x-mog::button>
        </div>
    </div>

    <x-mog::table class="w-150">
        <x-slot:caption>A list of your recent invoices.</x-slot>

        <x-slot:header>
            <x-mog::th>
                <x-mog::cell class="w-[100px]">Invoice</x-mog::cell>
                <x-mog::cell>Status</x-mog::cell>
                <x-mog::cell>Method</x-mog::cell>
                <x-mog::cell class="text-right">Amount</x-mog::cell>
            </x-mog::th>
        </x-slot>

        <x-slot:body>
            @foreach (range(1, 5) as $i)
                <x-mog::tr>
                    <x-mog::cell>INV-00{{ $i }}</x-mog::cell>
                    <x-mog::cell>{{ fake()->randomElement(['Paid', 'Pending', 'Failed']) }}</x-mog::cell>
                    <x-mog::cell>{{ fake()->randomElement(['Credit Card', 'PayPal', 'Bank Transfer']) }}</x-mog::cell>
                    <x-mog::cell class="text-right">${{ number_format(1000 * $i, 2) }}</x-mog::cell>
                </x-mog::tr>
            @endforeach
        </x-slot>

        <x-slot:footer>
            <x-mog::tr>
                <x-mog::cell colspan="3">Total</x-mog::cell>
                <x-mog::cell class="text-right">$15,000.00</x-mog::cell>
            </x-mog::tr>
        </x-slot>
    </x-mog::table>

    <div class="flex items-center space-x-4">
        <x-mog::skeleton class="h-12 w-12 rounded-full" />
        <div class="space-y-2">
            <x-mog::skeleton class="h-4 w-[250px]" />
            <x-mog::skeleton class="h-4 w-[200px]" />
        </div>
    </div>

    <div class="flex flex-col space-y-3">
        <x-mog::skeleton class="h-[125px] w-[250px] rounded-xl" />
        <div class="space-y-2">
            <x-mog::skeleton class="h-4 w-[250px]" />
            <x-mog::skeleton class="h-4 w-[200px]" />
        </div>
    </div>

    <x-mog::slide-over side="right">
        <x-slot:trigger>
            <x-mog::button variant="outline">Open slide-over</x-mog::button>
        </x-slot>

        <x-slot:header>
            <x-slot:title>Edit profile</x-slot>
            <x-slot:description>Make changes to your profile here. Click save when you&apos;re done.</x-slot>
        </x-slot>

        <x-slot:content>
            <div class="grid flex-1 auto-rows-min gap-6 px-4">
                <div class="grid gap-3">
                    <x-mog::label for="sheet-demo-name">Name</x-mog::label>
                    <x-mog::input
                        id="sheet-demo-name"
                        value="Pedro Duarte" />
                </div>
                <div class="grid gap-3">
                    <x-mog::label for="sheet-demo-username">Username</x-mog::label>
                    <x-mog::input
                        id="sheet-demo-username"
                        value="@peduarte" />
                </div>
            </div>
        </x-slot>

        <x-slot:footer>
            <x-slot:action>
                <x-mog::button x-on:click="toggle()">Save Changes</x-mog::button>
            </x-slot>

            <x-slot:cancel>
                <x-mog::button
                    variant="outline"
                    x-on:click="close()">
                    Close
                </x-mog::button>
            </x-slot>
        </x-slot>
    </x-mog::slide-over>

    <x-mog::scrollable class="h-72 w-48 rounded-md border">
        <div class="p-4">
            <h4 class="mb-4 text-sm font-medium leading-none">Tags</h4>
            @foreach (range(1, 50) as $tag)
                <div class="text-sm">{{ "v1.2.0-beta.{$tag}" }}</div>
                <x-mog::separator class="my-2" />
            @endforeach
        </div>
    </x-mog::scrollable>

    <div class="w-72">
        <div class="space-y-1">
            <h4 class="text-sm font-medium leading-none">Radix Primitives</h4>
            <p class="text-muted-foreground text-sm">An open-source UI component library.</p>
        </div>
        <x-mog::separator class="my-4" />
        <div class="flex h-5 items-center space-x-4 text-sm">
            <div>Blog</div>
            <x-mog::separator orientation="vertical" />
            <div>Docs</div>
            <x-mog::separator orientation="vertical" />
            <div>Source</div>
        </div>
    </div>

    <div class="flex flex-col gap-4">
        @php
            use Illuminate\Pagination\LengthAwarePaginator;
            use Illuminate\Pagination\Paginator;
            use Illuminate\Pagination\CursorPaginator;

            $page = request()->get('page', 1);

            $perPage = 20;

            $response = Http::get('https://dummyjson.com/products', ['limit' => $perPage, 'skip' => ($page - 1) * $perPage])->json();

            $simple = new Paginator(items: $response['products'], perPage: $perPage, currentPage: $page);
            $length = new LengthAwarePaginator(items: $response['products'], total: $response['total'], perPage: $perPage, currentPage: $page);
            $cursor = new CursorPaginator($response['products'], 2, null, ['parameters' => ['id']]);
        @endphp

        <x-mog::pagination :paginator="$simple" />
        <x-mog::pagination :paginator="$length" />
        <x-mog::pagination :paginator="$cursor" />
    </div>

    <div class="flex flex-col gap-4">
        <div class="grid w-full max-w-sm items-center gap-3">
            <x-mog::input
                type="email"
                placeholder="email" />
        </div>

        <div class="grid w-full max-w-sm items-center gap-3">
            <x-mog::input
                type="email"
                placeholder="email"
                disabled />
        </div>

        <div class="grid w-full max-w-sm items-center gap-3">
            <x-mog::label for="email">Email</x-mog::label>
            <x-mog::input
                type="email"
                id="email"
                placeholder="Email" />
        </div>
    </div>
    <div class="inline-flex gap-5">
        <x-mog::popover>
            <x-slot:trigger>
                <x-mog::button variant="outline">Open Popover</x-mog::button>
            </x-slot>

            <x-slot:content>
                <div class="grid gap-4">
                    <div class="space-y-2">
                        <h4 class="font-medium leading-none">Dimensions</h4>
                        <p class="text-muted-foreground text-sm">Set the dimensions for the layer.</p>
                    </div>
                    <div class="grid gap-2">
                        <div class="grid grid-cols-3 items-center gap-4">
                            <x-mog::label for="width">Width</x-mog::label>
                            <x-mog::input
                                id="width"
                                value="100%"
                                class="col-span-2 h-8" />
                        </div>
                        <div class="grid grid-cols-3 items-center gap-4">
                            <x-mog::label for="maxWidth">Max. width</x-mog::label>
                            <x-mog::input
                                id="maxWidth"
                                value="300px"
                                class="col-span-2 h-8" />
                        </div>
                        <div class="grid grid-cols-3 items-center gap-4">
                            <x-mog::label for="height">Height</x-mog::label>
                            <x-mog::input
                                id="height"
                                value="25px"
                                class="col-span-2 h-8" />
                        </div>
                        <div class="grid grid-cols-3 items-center gap-4">
                            <x-mog::label for="maxHeight">Max. height</x-mog::label>
                            <x-mog::input
                                id="maxHeight"
                                value="none"
                                class="col-span-2 h-8" />
                        </div>
                    </div>
                </div>
            </x-slot>
        </x-mog::popover>

        <x-mog::popover align="left">
            <x-slot:trigger>
                <x-mog::button variant="outline">Open Popover</x-mog::button>
            </x-slot>

            <x-slot:content>
                <div class="grid gap-4">
                    <div class="space-y-2">
                        <h4 class="font-medium leading-none">Dimensions</h4>
                        <p class="text-muted-foreground text-sm">Set the dimensions for the layer.</p>
                    </div>
                    <div class="grid gap-2">
                        <div class="grid grid-cols-3 items-center gap-4">
                            <x-mog::label for="width">Width</x-mog::label>
                            <x-mog::input
                                id="width"
                                value="100%"
                                class="col-span-2 h-8" />
                        </div>
                        <div class="grid grid-cols-3 items-center gap-4">
                            <x-mog::label for="maxWidth">Max. width</x-mog::label>
                            <x-mog::input
                                id="maxWidth"
                                value="300px"
                                class="col-span-2 h-8" />
                        </div>
                        <div class="grid grid-cols-3 items-center gap-4">
                            <x-mog::label for="height">Height</x-mog::label>
                            <x-mog::input
                                id="height"
                                value="25px"
                                class="col-span-2 h-8" />
                        </div>
                        <div class="grid grid-cols-3 items-center gap-4">
                            <x-mog::label for="maxHeight">Max. height</x-mog::label>
                            <x-mog::input
                                id="maxHeight"
                                value="none"
                                class="col-span-2 h-8" />
                        </div>
                    </div>
                </div>
            </x-slot>
        </x-mog::popover>

        <x-mog::popover align="right">
            <x-slot:trigger>
                <x-mog::button variant="outline">Open Popover</x-mog::button>
            </x-slot>

            <x-slot:content>
                <div class="grid gap-4">
                    <div class="space-y-2">
                        <h4 class="font-medium leading-none">Dimensions</h4>
                        <p class="text-muted-foreground text-sm">Set the dimensions for the layer.</p>
                    </div>
                    <div class="grid gap-2">
                        <div class="grid grid-cols-3 items-center gap-4">
                            <x-mog::label for="width">Width</x-mog::label>
                            <x-mog::input
                                id="width"
                                value="100%"
                                class="col-span-2 h-8" />
                        </div>
                        <div class="grid grid-cols-3 items-center gap-4">
                            <x-mog::label for="maxWidth">Max. width</x-mog::label>
                            <x-mog::input
                                id="maxWidth"
                                value="300px"
                                class="col-span-2 h-8" />
                        </div>
                        <div class="grid grid-cols-3 items-center gap-4">
                            <x-mog::label for="height">Height</x-mog::label>
                            <x-mog::input
                                id="height"
                                value="25px"
                                class="col-span-2 h-8" />
                        </div>
                        <div class="grid grid-cols-3 items-center gap-4">
                            <x-mog::label for="maxHeight">Max. height</x-mog::label>
                            <x-mog::input
                                id="maxHeight"
                                value="none"
                                class="col-span-2 h-8" />
                        </div>
                    </div>
                </div>
            </x-slot>
        </x-mog::popover>
    </div>

    <div class="flex flex-row flex-wrap items-center gap-12">
        <x-mog::avatar>
            <x-slot:img
                src="https://github.com/shadcn.png"
                alt="@shadcn" />
            <x-slot:initials>CN</x-slot>
        </x-mog::avatar>
        <x-mog::avatar class="rounded-lg">
            <x-slot:img
                src="https://github.com/laravel.png"
                alt="@laravel" />
            <x-slot:initials>ER</x-slot>
        </x-mog::avatar>
        <div class="*:data-[slot=avatar]:ring-background flex -space-x-2 *:data-[slot=avatar]:ring-2 *:data-[slot=avatar]:grayscale">
            <x-mog::avatar>
                <x-slot:img
                    src="https://github.com/taylorotwell.png"
                    alt="@taylorotwell" />
                <x-slot:initials>CN</x-slot>
            </x-mog::avatar>
            <x-mog::avatar>
                <x-slot:img
                    src="https://github.com/calebporzio.png"
                    alt="@calebporzio" />
                <x-slot:initials>LR</x-slot>
            </x-mog::avatar>
            <x-mog::avatar>
                <x-slot:img
                    src="https://github.com/aarondfrancis.png"
                    alt="@aarondfrancis" />
                <x-slot:initials>ER</x-slot>
            </x-mog::avatar>
        </div>
    </div>

    <div class="flex gap-2">
        <x-mog::button>Button</x-mog::button>
        <x-mog::button variant="outline">Button</x-mog::button>
        <x-mog::button variant="destructive">Button</x-mog::button>
        <x-mog::button variant="secondary">Button</x-mog::button>
        <x-mog::button variant="ghost">Button</x-mog::button>
        <x-mog::button variant="link">Button</x-mog::button>
    </div>

    <div class="items-top flex gap-2">
        <x-mog::checkbox id="checkbox" />
        <x-mog::label for="checkbox">Accept terms and conditions</x-mog::label>
    </div>

    <div class="flex items-center gap-2">
        <x-mog::checkbox id="terms" />
        <x-mog::label for="terms">Accept terms and conditions</x-mog::label>
    </div>

    <x-mog::card class="w-[400px]">
        <x-slot:header>
            <x-slot:title>Notifications</x-slot>
            <x-slot:description>You have 3 unread messages.</x-slot>
        </x-slot>

        <x-slot:content class="grid gap-4">
            <div class="flex items-center space-x-4 rounded-md border p-4">
                @svg('tabler-bell-ringing')
                <div class="flex-1 space-y-1">
                    <p class="text-sm font-medium leading-none">Push Notifications</p>
                    <p class="text-muted-foreground text-sm">Send notifications to device.</p>
                </div>
                <x-mog::switch />
            </div>
            <div>
                @php
                    $notifications = [
                        ['title' => 'Your call has been confirmed.', 'description' => '1 hour ago'],
                        ['title' => 'You have a new message!', 'description' => '1 hour ago'],
                        ['title' => 'Your subscription is expiring soon!', 'description' => '2 hours ago'],
                    ];
                @endphp

                @foreach ($notifications as $notification)
                    <div class="mb-4 grid grid-cols-[25px_1fr] items-start pb-4 last:mb-0 last:pb-0">
                        <span class="flex h-2 w-2 translate-y-1 rounded-full bg-sky-500"></span>
                        <div class="space-y-1">
                            <p class="text-sm font-medium leading-none">{{ $notification['title'] }}</p>
                            <p class="text-muted-foreground text-sm">{{ $notification['description'] }}</p>
                        </div>
                    </div>
                @endforeach
            </div>
        </x-slot>

        <x-slot:footer>
            <x-mog::button class="w-full">
                @svg('tabler-check')
                Mark all as read
            </x-mog::button>
        </x-slot>
    </x-mog::card>

    <x-mog::group>
        <x-mog::accordion>
            <x-slot:trigger>One</x-slot>

            <x-slot:content>
                <div>
                    Lorem ipsum dolor sit amet consectetur adipisicing elit. Odio est impedit harum officiis dolor quibusdam et non, natus iure id aliquid
                    totam, explicabo vel inventore voluptates, consectetur optio sunt. Id!
                </div>
            </x-slot>
        </x-mog::accordion>

        <x-mog::accordion>
            <x-slot:trigger>Two</x-slot>

            <x-slot:content>
                <div>
                    Lorem ipsum dolor sit amet consectetur adipisicing elit. Odio est impedit harum officiis dolor quibusdam et non, natus iure id aliquid
                    totam, explicabo vel inventore voluptates, consectetur optio sunt. Id!
                </div>
            </x-slot>
        </x-mog::accordion>

        <x-mog::accordion>
            <x-slot:trigger>Three</x-slot>

            <x-slot:content>
                <div>
                    Lorem ipsum dolor sit amet consectetur adipisicing elit. Odio est impedit harum officiis dolor quibusdam et non, natus iure id aliquid
                    totam, explicabo vel inventore voluptates, consectetur optio sunt. Id!
                </div>
            </x-slot>
        </x-mog::accordion>
    </x-mog::group>

    <x-mog::alert>
        <x-slot:icon>
            @svg('tabler-terminal', 'h-4 w-4')
        </x-slot>

        <x-slot:title>Head up!</x-slot>

        <x-slot:content>
            <div>You can add components to your app using the cli.</div>
        </x-slot>
    </x-mog::alert>

    <x-mog::alert variant="destructive">
        <x-slot:icon>
            @svg('tabler-alert-circle', 'h-4 w-4')
        </x-slot>

        <x-slot:title>Error</x-slot>

        <x-slot:content>
            <div>Your session has expired. Please log in again.</div>
        </x-slot>
    </x-mog::alert>

    <x-mog::alert variant="destructive">
        <x-slot:icon>
            @svg('tabler-alert-circle', 'h-4 w-4')
        </x-slot>

        <x-slot:title>Unable to process your payment.</x-slot>

        <x-slot:content>
            <p>Please verify your billing information and try again.</p>
            <ul class="list-inside list-disc text-sm">
                <li>Check your card details</li>
                <li>Ensure sufficient funds</li>
                <li>Verify billing address</li>
            </ul>
        </x-slot>
    </x-mog::alert>

    <x-mog::dialog>
        <x-slot:trigger>
            <x-mog::button variant="outline">Open dialog</x-mog::button>
        </x-slot>

        <x-slot:title>Are you absolutely sure?</x-slot>

        <x-slot:content>
            This action cannot be undone. This will permanently delete your account and remove your data from our servers.
        </x-slot>

        <x-slot:footer>
            <x-slot:cancel>
                <x-mog::button
                    variant="outline"
                    x-on:click="close()">
                    Cancel
                </x-mog::button>
            </x-slot>

            <x-slot:action>
                <x-mog::button x-on:click="toggle()">Continue</x-mog::button>
            </x-slot>
        </x-slot>
    </x-mog::dialog>

    <x-mog::aspect-ratio ratio="16 / 9">
        <img
            src="https://images.unsplash.com/photo-1742943679521-f4736500a471?q=80&w=4140&auto=format&fit=crop&ixlib=rb-4.0.3&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D"
            alt="Photo by Drew Beamer"
            fill
            class="h-full w-full rounded-md object-cover" />
    </x-mog::aspect-ratio>

    <div class="flex gap-2">
        <x-mog::badge>Badge</x-mog::badge>
        <x-mog::badge variant="outline">Badge</x-mog::badge>
        <x-mog::badge variant="destructive">Badge</x-mog::badge>
        <x-mog::badge variant="secondary">Badge</x-mog::badge>
    </div>

</div>
