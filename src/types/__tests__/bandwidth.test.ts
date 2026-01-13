/**
 * Bandwidth Throttling Types Unit Tests
 *
 * Tests for the bandwidth throttling type utilities and formatting functions.
 */

import { describe, it, expect } from 'vitest';

import { formatBandwidth, formatMbps, parseBandwidth, DEFAULT_BANDWIDTH_SETTINGS, BANDWIDTH_PRESETS } from '../bandwidth';

describe('Bandwidth Type Utilities', () => {
    describe('formatBandwidth', () => {
        it('should format unlimited (0) correctly', () => {
            expect(formatBandwidth(0)).toBe('Unlimited');
        });

        it('should format bytes per second', () => {
            expect(formatBandwidth(500)).toBe('500 B/s');
        });

        it('should format kilobytes per second', () => {
            expect(formatBandwidth(1024)).toBe('1.0 KB/s');
            expect(formatBandwidth(5 * 1024)).toBe('5.0 KB/s');
        });

        it('should format megabytes per second', () => {
            expect(formatBandwidth(1024 * 1024)).toBe('1.0 MB/s');
            expect(formatBandwidth(5 * 1024 * 1024)).toBe('5.0 MB/s');
        });

        it('should format gigabytes per second', () => {
            expect(formatBandwidth(1024 * 1024 * 1024)).toBe('1.00 GB/s');
            expect(formatBandwidth(2.5 * 1024 * 1024 * 1024)).toBe('2.50 GB/s');
        });
    });

    describe('formatMbps', () => {
        it('should format unlimited (0) correctly', () => {
            expect(formatMbps(0)).toBe('Unlimited');
        });

        it('should convert bytes/sec to Mbps', () => {
            // 1 Mbps = 125,000 bytes/sec
            expect(formatMbps(125000)).toBe('1.0 Mbps');
            expect(formatMbps(625000)).toBe('5.0 Mbps');
            expect(formatMbps(1250000)).toBe('10.0 Mbps');
        });
    });

    describe('parseBandwidth', () => {
        it('should parse unlimited', () => {
            expect(parseBandwidth('unlimited')).toBe(0);
            expect(parseBandwidth('Unlimited')).toBe(0);
            expect(parseBandwidth('0')).toBe(0);
        });

        it('should parse bytes per second', () => {
            expect(parseBandwidth('500')).toBe(500);
            expect(parseBandwidth('500b')).toBe(500);
            expect(parseBandwidth('500 B/s')).toBe(500);
        });

        it('should parse kilobytes per second', () => {
            expect(parseBandwidth('1kb')).toBe(1024);
            expect(parseBandwidth('5 KB')).toBe(5 * 1024);
            expect(parseBandwidth('10KB/s')).toBe(10 * 1024);
        });

        it('should parse megabytes per second', () => {
            expect(parseBandwidth('1mb')).toBe(1024 * 1024);
            expect(parseBandwidth('5 MB')).toBe(5 * 1024 * 1024);
            expect(parseBandwidth('10MB/s')).toBe(10 * 1024 * 1024);
        });

        it('should parse gigabytes per second', () => {
            expect(parseBandwidth('1gb')).toBe(1024 * 1024 * 1024);
            expect(parseBandwidth('2 GB')).toBe(2 * 1024 * 1024 * 1024);
        });

        it('should handle decimal values', () => {
            expect(parseBandwidth('1.5mb')).toBe(Math.floor(1.5 * 1024 * 1024));
            expect(parseBandwidth('2.5 GB')).toBe(Math.floor(2.5 * 1024 * 1024 * 1024));
        });
    });

    describe('DEFAULT_BANDWIDTH_SETTINGS', () => {
        it('should have disabled throttling by default', () => {
            expect(DEFAULT_BANDWIDTH_SETTINGS.enabled).toBe(false);
        });

        it('should have unlimited speeds by default', () => {
            expect(DEFAULT_BANDWIDTH_SETTINGS.uploadLimit).toBe(0);
            expect(DEFAULT_BANDWIDTH_SETTINGS.downloadLimit).toBe(0);
        });

        it('should have burst enabled by default', () => {
            expect(DEFAULT_BANDWIDTH_SETTINGS.burstEnabled).toBe(true);
            expect(DEFAULT_BANDWIDTH_SETTINGS.burstMultiplier).toBe(1.5);
        });

        it('should have schedule disabled by default', () => {
            expect(DEFAULT_BANDWIDTH_SETTINGS.schedule.enabled).toBe(false);
        });

        it('should have weekday schedule by default', () => {
            const { days } = DEFAULT_BANDWIDTH_SETTINGS.schedule;
            expect(days.monday).toBe(true);
            expect(days.tuesday).toBe(true);
            expect(days.wednesday).toBe(true);
            expect(days.thursday).toBe(true);
            expect(days.friday).toBe(true);
            expect(days.saturday).toBe(false);
            expect(days.sunday).toBe(false);
        });

        it('should have 9-5 time range by default', () => {
            const { timeRange } = DEFAULT_BANDWIDTH_SETTINGS.schedule;
            expect(timeRange.startHour).toBe(9);
            expect(timeRange.startMinute).toBe(0);
            expect(timeRange.endHour).toBe(17);
            expect(timeRange.endMinute).toBe(0);
        });
    });

    describe('BANDWIDTH_PRESETS', () => {
        it('should have unlimited preset', () => {
            expect(BANDWIDTH_PRESETS.unlimited).toBe(0);
        });

        it('should have correct Mbps conversions', () => {
            // 1 Mbps = 125 KB/s = 128,000 bytes/s (approximately)
            expect(BANDWIDTH_PRESETS['1mbps']).toBe(125 * 1024);
            expect(BANDWIDTH_PRESETS['5mbps']).toBe(625 * 1024);
        });

        it('should have higher speed presets', () => {
            expect(BANDWIDTH_PRESETS['10mbps']).toBe(1.25 * 1024 * 1024);
            expect(BANDWIDTH_PRESETS['50mbps']).toBe(6.25 * 1024 * 1024);
            expect(BANDWIDTH_PRESETS['100mbps']).toBe(12.5 * 1024 * 1024);
        });
    });
});
