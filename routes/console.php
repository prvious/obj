<?php

use Illuminate\Support\Facades\Artisan;

Artisan::command('t', function () {

    $endpoints = require __DIR__.'/../vendor/aws/aws-sdk-php/src/data/endpoints.json.php';

    $regions = array_keys($endpoints['partitions'][0]['regions']);

    dd($regions);
});
