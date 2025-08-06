import { queryParams, type QueryParams } from './../../../../../wayfinder'
/**
* @see \Native\Laravel\Http\Controllers\CreateSecurityCookieController::__invoke
* @see vendor/nativephp/laravel/src/Http/Controllers/CreateSecurityCookieController.php:9
* @route '/_native/api/cookie'
*/
const CreateSecurityCookieController = (options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'get',
} => ({
    url: CreateSecurityCookieController.url(options),
    method: 'get',
})

CreateSecurityCookieController.definition = {
    methods: ['get','head'],
    url: '/_native/api/cookie',
}

/**
* @see \Native\Laravel\Http\Controllers\CreateSecurityCookieController::__invoke
* @see vendor/nativephp/laravel/src/Http/Controllers/CreateSecurityCookieController.php:9
* @route '/_native/api/cookie'
*/
CreateSecurityCookieController.url = (options?: { query?: QueryParams, mergeQuery?: QueryParams }) => {
    return CreateSecurityCookieController.definition.url + queryParams(options)
}

/**
* @see \Native\Laravel\Http\Controllers\CreateSecurityCookieController::__invoke
* @see vendor/nativephp/laravel/src/Http/Controllers/CreateSecurityCookieController.php:9
* @route '/_native/api/cookie'
*/
CreateSecurityCookieController.get = (options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'get',
} => ({
    url: CreateSecurityCookieController.url(options),
    method: 'get',
})

/**
* @see \Native\Laravel\Http\Controllers\CreateSecurityCookieController::__invoke
* @see vendor/nativephp/laravel/src/Http/Controllers/CreateSecurityCookieController.php:9
* @route '/_native/api/cookie'
*/
CreateSecurityCookieController.head = (options?: { query?: QueryParams, mergeQuery?: QueryParams }): {
    url: string,
    method: 'head',
} => ({
    url: CreateSecurityCookieController.url(options),
    method: 'head',
})

export default CreateSecurityCookieController