import { Brand } from "@/components/shell/brand";

export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 p-4">
      <Brand />
      <div className="rounded-card border border-line bg-surface p-6 sm:p-8">
        {children}
      </div>
    </main>
  );
}
