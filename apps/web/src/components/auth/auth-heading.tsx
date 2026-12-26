export function AuthHeading({ title, text }: { title: string; text: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-xl font-bold tracking-tight">{title}</h1>
      <p className="mt-1 text-muted">{text}</p>
    </div>
  );
}
