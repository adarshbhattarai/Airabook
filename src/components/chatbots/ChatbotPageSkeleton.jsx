import { LoadingRegion, Skeleton } from '@/components/ui/skeleton';

// Mirrors the Chatbots layout: header, settings on the left, preview on the right.
const ChatbotPageSkeleton = ({ label }) => (
  <LoadingRegion label={label} className="flex min-h-full flex-col">
    <div className="border-b border-border px-4 py-4 md:px-8"><Skeleton className="h-7 w-32" /><Skeleton className="mt-2 h-4 w-48" /></div>
    <div className="grid flex-1 xl:grid-cols-2">
      <div className="min-h-[34rem] px-4 py-5 md:px-8">
        <Skeleton className="h-4 w-full" />
        <div className="mb-6 mt-5 flex gap-5 border-b border-border pb-3"><Skeleton className="h-4 w-16" /><Skeleton className="h-4 w-12" /><Skeleton className="h-4 w-12" /></div>
        <Skeleton className="h-4 w-24" /><Skeleton className="mt-3 h-28 w-full rounded-control" />
        <Skeleton className="mt-7 h-4 w-48" /><Skeleton className="mt-3 h-28 w-full rounded-card" />
      </div>
      <div className="min-h-[34rem] border-border bg-sidebar px-4 py-5 md:px-8 xl:border-l"><Skeleton className="h-5 w-32" /><Skeleton className="mt-4 h-[28rem] w-full rounded-card" /></div>
    </div>
  </LoadingRegion>
);

export default ChatbotPageSkeleton;
