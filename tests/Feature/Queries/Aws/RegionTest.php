<?php

declare(strict_types=1);

use App\Queries\Aws\Region;
use Illuminate\Support\Collection;

describe('Region Query Class', function () {
    it('returns a collection of regions', function () {
        $regionQuery = new Region;

        $result = $regionQuery->all();

        expect($result)->toBeInstanceOf(Collection::class)
            ->and($result)->not->toBeEmpty();
    });

    it('includes standard AWS regions', function () {
        $regionQuery = new Region;

        $result = $regionQuery->all();

        expect($result)->toContain('us-east-1')
            ->and($result)->toContain('us-west-2')
            ->and($result)->toContain('eu-west-1')
            ->and($result)->toContain('ap-southeast-1');
    });

    it('returns exactly 33 regions', function () {
        $regionQuery = new Region;

        $result = $regionQuery->all();

        expect($result)->toHaveCount(33);
    });
});
