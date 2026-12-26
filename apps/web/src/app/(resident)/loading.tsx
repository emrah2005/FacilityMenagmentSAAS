import { Skeleton } from "@/components/ui/states";

export default function Loading() {
  return (
    <main className="mx-auto w-full max-w-lg space-y-4 p-4">
      <Skeleton className="h-10" />
      <Skeleton className="h-96" />
    </main>
  );
}
