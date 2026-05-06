import { Skeleton } from "@/components/ui/skeleton";

export default function ToolCardSkeleton() {
  return (
    <div className="rounded-xl border border-border/60 bg-card overflow-hidden shadow-sm">
      <Skeleton className="aspect-[16/10] w-full" />
      <div className="p-4 pt-3 space-y-2.5">
        <Skeleton className="h-[18px] w-2/3 rounded-md" />
        <div className="space-y-1.5">
          <Skeleton className="h-3 w-full rounded-md" />
          <Skeleton className="h-3 w-4/5 rounded-md" />
        </div>
        <div className="flex items-center justify-between pt-1">
          <div className="flex gap-1.5">
            <Skeleton className="h-5 w-16 rounded-full" />
            <Skeleton className="h-5 w-12 rounded-full" />
          </div>
          <Skeleton className="h-6 w-12 rounded-md" />
        </div>
      </div>
    </div>
  );
}
