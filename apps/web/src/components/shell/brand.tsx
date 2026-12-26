import { APP_NAME, APP_SHORT_NAME } from "@/lib/brand";

export function Brand() {
  return (
    <div className="flex items-center gap-3">
      <span
        aria-hidden
        className="grid size-9 shrink-0 place-items-center rounded-control bg-brand text-xs font-bold text-white"
      >
        {APP_SHORT_NAME}
      </span>
      <span className="leading-tight font-semibold">{APP_NAME}</span>
    </div>
  );
}
