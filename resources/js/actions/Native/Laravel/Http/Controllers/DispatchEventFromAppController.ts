import { queryParams, type QueryParams } from './../../../../../wayfinder'
/**
* @see \Native\Laravel\Http\Controllers\DispatchEventFromAppController::__invoke
* @see vendor/nativephp/laravel/src/Http/Controllers/DispatchEventFromAppController.php:9
* @route '/_native/api/events'
*/
const DispatchEventFromAppController = (options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'post',
} => ({
    url: DispatchEventFromAppController.url(options),
    method: 'post',
})

DispatchEventFromAppController.definition = {
    methods: ['post'],
    url: '/_native/api/events',
}

/**
* @see \Native\Laravel\Http\Controllers\DispatchEventFromAppController::__invoke
* @see vendor/nativephp/laravel/src/Http/Controllers/DispatchEventFromAppController.php:9
* @route '/_native/api/events'
*/
DispatchEventFromAppController.url = (options?: { query?: QueryParams, mergeQuery?: QueryParams }) => {
    return DispatchEventFromAppController.definition.url + queryParams(options)
}

/**
* @see \Native\Laravel\Http\Controllers\DispatchEventFromAppController::__invoke
* @see vendor/nativephp/laravel/src/Http/Controllers/DispatchEventFromAppController.php:9
* @route '/_native/api/events'
*/
DispatchEventFromAppController.post = (options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'post',
} => ({
    url: DispatchEventFromAppController.url(options),
    method: 'post',
})

export default DispatchEventFromAppController