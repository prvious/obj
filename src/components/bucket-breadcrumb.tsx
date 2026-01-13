import { Link } from '@tanstack/react-router';
import { Home } from 'lucide-react';

import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from '@/components/ui/breadcrumb';

interface BucketBreadcrumbProps {
    /** The S3 bucket name (root of the breadcrumb) */
    bucketName: string;
    /** Connection ID for navigation */
    connectionId: string;
    /** Current prefix/path within the bucket (e.g., "docs/reports/2024/") */
    prefix?: string;
    /** Callback when a breadcrumb segment is clicked */
    onNavigate?: (prefix: string) => void;
}

/**
 * Parses an S3 prefix into path segments
 * @example "docs/reports/2024/" => ["docs", "reports", "2024"]
 */
function parsePrefix(prefix: string): string[] {
    if (!prefix) return [];
    // Remove trailing slash and split by /
    return prefix.replace(/\/$/, '').split('/').filter(Boolean);
}

/**
 * Builds the prefix for a given segment index
 * @example segments = ["docs", "reports"], index = 0 => "docs/"
 * @example segments = ["docs", "reports"], index = 1 => "docs/reports/"
 */
function buildPrefixForSegment(segments: string[], index: number): string {
    return segments.slice(0, index + 1).join('/') + '/';
}

/**
 * Breadcrumb navigation for S3 bucket paths.
 * Displays bucket name as root and folder hierarchy from S3 key prefixes.
 * Supports clicking breadcrumb segments to navigate to parent folders.
 */
export function BucketBreadcrumb({ bucketName, connectionId, prefix = '', onNavigate }: BucketBreadcrumbProps) {
    const segments = parsePrefix(prefix);
    const isAtRoot = segments.length === 0;

    const handleNavigate = (newPrefix: string) => {
        onNavigate?.(newPrefix);
    };

    return (
        <Breadcrumb data-testid='bucket-breadcrumb'>
            <BreadcrumbList>
                {/* Root - Bucket Name */}
                <BreadcrumbItem>
                    {isAtRoot ? (
                        <BreadcrumbPage className='flex items-center gap-1.5'>
                            <Home className='size-3.5' />
                            <span>{bucketName}</span>
                        </BreadcrumbPage>
                    ) : (
                        <BreadcrumbLink
                            render={
                                <Link
                                    to='/$connectionId/buckets/$bucketName'
                                    params={{ connectionId, bucketName }}
                                    search={{}}
                                    onClick={() => handleNavigate('')}
                                    className='flex items-center gap-1.5'
                                />
                            }
                        >
                            <Home className='size-3.5' />
                            <span>{bucketName}</span>
                        </BreadcrumbLink>
                    )}
                </BreadcrumbItem>

                {/* Path Segments */}
                {segments.map((segment, index) => {
                    const isLast = index === segments.length - 1;
                    const segmentPrefix = buildPrefixForSegment(segments, index);

                    return (
                        <span key={segmentPrefix} className='contents'>
                            <BreadcrumbSeparator />
                            <BreadcrumbItem>
                                {isLast ? (
                                    <BreadcrumbPage>{segment}</BreadcrumbPage>
                                ) : (
                                    <BreadcrumbLink
                                        render={
                                            <Link
                                                to='/$connectionId/buckets/$bucketName'
                                                params={{ connectionId, bucketName }}
                                                search={{ prefix: segmentPrefix }}
                                                onClick={() => handleNavigate(segmentPrefix)}
                                            />
                                        }
                                    >
                                        {segment}
                                    </BreadcrumbLink>
                                )}
                            </BreadcrumbItem>
                        </span>
                    );
                })}
            </BreadcrumbList>
        </Breadcrumb>
    );
}
