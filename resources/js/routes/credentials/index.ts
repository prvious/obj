import { queryParams, type QueryParams } from './../../wayfinder'
/**
* @see \App\Http\Controllers\CredentialController::index
* @see app/Http/Controllers/CredentialController.php:12
* @route '/credentials'
*/
export const index = (options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'get',
} => ({
    url: index.url(options),
    method: 'get',
})

index.definition = {
    methods: ['get','head'],
    url: '/credentials',
}

/**
* @see \App\Http\Controllers\CredentialController::index
* @see app/Http/Controllers/CredentialController.php:12
* @route '/credentials'
*/
index.url = (options?: { query?: QueryParams, mergeQuery?: QueryParams }) => {
    return index.definition.url + queryParams(options)
}

/**
* @see \App\Http\Controllers\CredentialController::index
* @see app/Http/Controllers/CredentialController.php:12
* @route '/credentials'
*/
index.get = (options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'get',
} => ({
    url: index.url(options),
    method: 'get',
})

/**
* @see \App\Http\Controllers\CredentialController::index
* @see app/Http/Controllers/CredentialController.php:12
* @route '/credentials'
*/
index.head = (options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'head',
} => ({
    url: index.url(options),
    method: 'head',
})

/**
* @see \App\Http\Controllers\CredentialController::create
* @see app/Http/Controllers/CredentialController.php:19
* @route '/credentials/create'
*/
export const create = (options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'get',
} => ({
    url: create.url(options),
    method: 'get',
})

create.definition = {
    methods: ['get','head'],
    url: '/credentials/create',
}

/**
* @see \App\Http\Controllers\CredentialController::create
* @see app/Http/Controllers/CredentialController.php:19
* @route '/credentials/create'
*/
create.url = (options?: { query?: QueryParams, mergeQuery?: QueryParams }) => {
    return create.definition.url + queryParams(options)
}

/**
* @see \App\Http\Controllers\CredentialController::create
* @see app/Http/Controllers/CredentialController.php:19
* @route '/credentials/create'
*/
create.get = (options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'get',
} => ({
    url: create.url(options),
    method: 'get',
})

/**
* @see \App\Http\Controllers\CredentialController::create
* @see app/Http/Controllers/CredentialController.php:19
* @route '/credentials/create'
*/
create.head = (options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'head',
} => ({
    url: create.url(options),
    method: 'head',
})

/**
* @see \App\Http\Controllers\CredentialController::store
* @see app/Http/Controllers/CredentialController.php:24
* @route '/credentials'
*/
export const store = (options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'post',
} => ({
    url: store.url(options),
    method: 'post',
})

store.definition = {
    methods: ['post'],
    url: '/credentials',
}

/**
* @see \App\Http\Controllers\CredentialController::store
* @see app/Http/Controllers/CredentialController.php:24
* @route '/credentials'
*/
store.url = (options?: { query?: QueryParams, mergeQuery?: QueryParams }) => {
    return store.definition.url + queryParams(options)
}

/**
* @see \App\Http\Controllers\CredentialController::store
* @see app/Http/Controllers/CredentialController.php:24
* @route '/credentials'
*/
store.post = (options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'post',
} => ({
    url: store.url(options),
    method: 'post',
})

/**
* @see \App\Http\Controllers\CredentialController::show
* @see app/Http/Controllers/CredentialController.php:33
* @route '/credentials/{credential}'
*/
export const show = (args: { credential: number | { id: number } } | [credential: number | { id: number } ] | number | { id: number }, options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'get',
} => ({
    url: show.url(args, options),
    method: 'get',
})

show.definition = {
    methods: ['get','head'],
    url: '/credentials/{credential}',
}

/**
* @see \App\Http\Controllers\CredentialController::show
* @see app/Http/Controllers/CredentialController.php:33
* @route '/credentials/{credential}'
*/
show.url = (args: { credential: number | { id: number } } | [credential: number | { id: number } ] | number | { id: number }, options?: { query?: QueryParams, mergeQuery?: QueryParams }) => {
    if (typeof args === 'string' || typeof args === 'number') {
        args = { credential: args }
    }

    if (typeof args === 'object' && !Array.isArray(args) && 'id' in args) {
        args = { credential: args.id }
    }

    if (Array.isArray(args)) {
        args = {
            credential: args[0],
        }
    }

    const parsedArgs = {
        credential: typeof args.credential === 'object'
        ? args.credential.id
        : args.credential,
    }

    return show.definition.url
            .replace('{credential}', parsedArgs.credential.toString())
            .replace(/\/+$/, '') + queryParams(options)
}

/**
* @see \App\Http\Controllers\CredentialController::show
* @see app/Http/Controllers/CredentialController.php:33
* @route '/credentials/{credential}'
*/
show.get = (args: { credential: number | { id: number } } | [credential: number | { id: number } ] | number | { id: number }, options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'get',
} => ({
    url: show.url(args, options),
    method: 'get',
})

/**
* @see \App\Http\Controllers\CredentialController::show
* @see app/Http/Controllers/CredentialController.php:33
* @route '/credentials/{credential}'
*/
show.head = (args: { credential: number | { id: number } } | [credential: number | { id: number } ] | number | { id: number }, options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'head',
} => ({
    url: show.url(args, options),
    method: 'head',
})

/**
* @see \App\Http\Controllers\CredentialController::edit
* @see app/Http/Controllers/CredentialController.php:40
* @route '/credentials/{credential}/edit'
*/
export const edit = (args: { credential: number | { id: number } } | [credential: number | { id: number } ] | number | { id: number }, options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'get',
} => ({
    url: edit.url(args, options),
    method: 'get',
})

edit.definition = {
    methods: ['get','head'],
    url: '/credentials/{credential}/edit',
}

/**
* @see \App\Http\Controllers\CredentialController::edit
* @see app/Http/Controllers/CredentialController.php:40
* @route '/credentials/{credential}/edit'
*/
edit.url = (args: { credential: number | { id: number } } | [credential: number | { id: number } ] | number | { id: number }, options?: { query?: QueryParams, mergeQuery?: QueryParams }) => {
    if (typeof args === 'string' || typeof args === 'number') {
        args = { credential: args }
    }

    if (typeof args === 'object' && !Array.isArray(args) && 'id' in args) {
        args = { credential: args.id }
    }

    if (Array.isArray(args)) {
        args = {
            credential: args[0],
        }
    }

    const parsedArgs = {
        credential: typeof args.credential === 'object'
        ? args.credential.id
        : args.credential,
    }

    return edit.definition.url
            .replace('{credential}', parsedArgs.credential.toString())
            .replace(/\/+$/, '') + queryParams(options)
}

/**
* @see \App\Http\Controllers\CredentialController::edit
* @see app/Http/Controllers/CredentialController.php:40
* @route '/credentials/{credential}/edit'
*/
edit.get = (args: { credential: number | { id: number } } | [credential: number | { id: number } ] | number | { id: number }, options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'get',
} => ({
    url: edit.url(args, options),
    method: 'get',
})

/**
* @see \App\Http\Controllers\CredentialController::edit
* @see app/Http/Controllers/CredentialController.php:40
* @route '/credentials/{credential}/edit'
*/
edit.head = (args: { credential: number | { id: number } } | [credential: number | { id: number } ] | number | { id: number }, options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'head',
} => ({
    url: edit.url(args, options),
    method: 'head',
})

/**
* @see \App\Http\Controllers\CredentialController::update
* @see app/Http/Controllers/CredentialController.php:47
* @route '/credentials/{credential}'
*/
export const update = (args: { credential: number | { id: number } } | [credential: number | { id: number } ] | number | { id: number }, options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'put',
} => ({
    url: update.url(args, options),
    method: 'put',
})

update.definition = {
    methods: ['put','patch'],
    url: '/credentials/{credential}',
}

/**
* @see \App\Http\Controllers\CredentialController::update
* @see app/Http/Controllers/CredentialController.php:47
* @route '/credentials/{credential}'
*/
update.url = (args: { credential: number | { id: number } } | [credential: number | { id: number } ] | number | { id: number }, options?: { query?: QueryParams, mergeQuery?: QueryParams }) => {
    if (typeof args === 'string' || typeof args === 'number') {
        args = { credential: args }
    }

    if (typeof args === 'object' && !Array.isArray(args) && 'id' in args) {
        args = { credential: args.id }
    }

    if (Array.isArray(args)) {
        args = {
            credential: args[0],
        }
    }

    const parsedArgs = {
        credential: typeof args.credential === 'object'
        ? args.credential.id
        : args.credential,
    }

    return update.definition.url
            .replace('{credential}', parsedArgs.credential.toString())
            .replace(/\/+$/, '') + queryParams(options)
}

/**
* @see \App\Http\Controllers\CredentialController::update
* @see app/Http/Controllers/CredentialController.php:47
* @route '/credentials/{credential}'
*/
update.put = (args: { credential: number | { id: number } } | [credential: number | { id: number } ] | number | { id: number }, options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'put',
} => ({
    url: update.url(args, options),
    method: 'put',
})

/**
* @see \App\Http\Controllers\CredentialController::update
* @see app/Http/Controllers/CredentialController.php:47
* @route '/credentials/{credential}'
*/
update.patch = (args: { credential: number | { id: number } } | [credential: number | { id: number } ] | number | { id: number }, options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'patch',
} => ({
    url: update.url(args, options),
    method: 'patch',
})

/**
* @see \App\Http\Controllers\CredentialController::destroy
* @see app/Http/Controllers/CredentialController.php:55
* @route '/credentials/{credential}'
*/
export const destroy = (args: { credential: number | { id: number } } | [credential: number | { id: number } ] | number | { id: number }, options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'delete',
} => ({
    url: destroy.url(args, options),
    method: 'delete',
})

destroy.definition = {
    methods: ['delete'],
    url: '/credentials/{credential}',
}

/**
* @see \App\Http\Controllers\CredentialController::destroy
* @see app/Http/Controllers/CredentialController.php:55
* @route '/credentials/{credential}'
*/
destroy.url = (args: { credential: number | { id: number } } | [credential: number | { id: number } ] | number | { id: number }, options?: { query?: QueryParams, mergeQuery?: QueryParams }) => {
    if (typeof args === 'string' || typeof args === 'number') {
        args = { credential: args }
    }

    if (typeof args === 'object' && !Array.isArray(args) && 'id' in args) {
        args = { credential: args.id }
    }

    if (Array.isArray(args)) {
        args = {
            credential: args[0],
        }
    }

    const parsedArgs = {
        credential: typeof args.credential === 'object'
        ? args.credential.id
        : args.credential,
    }

    return destroy.definition.url
            .replace('{credential}', parsedArgs.credential.toString())
            .replace(/\/+$/, '') + queryParams(options)
}

/**
* @see \App\Http\Controllers\CredentialController::destroy
* @see app/Http/Controllers/CredentialController.php:55
* @route '/credentials/{credential}'
*/
destroy.delete = (args: { credential: number | { id: number } } | [credential: number | { id: number } ] | number | { id: number }, options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'delete',
} => ({
    url: destroy.url(args, options),
    method: 'delete',
})

const credentials = {
    index,
    create,
    store,
    show,
    edit,
    update,
    destroy,
}

export default credentials