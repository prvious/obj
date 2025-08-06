import { queryParams, type QueryParams } from './../../../../../wayfinder'
/**
* @see \Native\Laravel\Http\Controllers\NativeAppBootedController::__invoke
* @see vendor/nativephp/laravel/src/Http/Controllers/NativeAppBootedController.php:10
* @route '/_native/api/booted'
*/
const NativeAppBootedController = (options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'post',
} => ({
    url: NativeAppBootedController.url(options),
    method: 'post',
})

NativeAppBootedController.definition = {
    methods: ['post'],
    url: '/_native/api/booted',
}

/**
* @see \Native\Laravel\Http\Controllers\NativeAppBootedController::__invoke
* @see vendor/nativephp/laravel/src/Http/Controllers/NativeAppBootedController.php:10
* @route '/_native/api/booted'
*/
NativeAppBootedController.url = (options?: { query?: QueryParams, mergeQuery?: QueryParams }) => {
    return NativeAppBootedController.definition.url + queryParams(options)
}

/**
* @see \Native\Laravel\Http\Controllers\NativeAppBootedController::__invoke
* @see vendor/nativephp/laravel/src/Http/Controllers/NativeAppBootedController.php:10
* @route '/_native/api/booted'
*/
NativeAppBootedController.post = (options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'post',
} => ({
    url: NativeAppBootedController.url(options),
    method: 'post',
})

export default NativeAppBootedController