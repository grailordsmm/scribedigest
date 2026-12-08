import { Skeleton } from '@/components/ui/skeleton';

export default function Loading() {
  return <div role="status" className="space-y-4">
    <span className="sr-only">Loading Analytics</span>
    <Skeleton className="h-8 w-32 motion-reduce:animate-none" />
    <Skeleton className="h-28 w-full motion-reduce:animate-none" />
  </div>;
}
