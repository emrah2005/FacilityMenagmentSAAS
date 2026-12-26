import NotFound from "./(app)/not-found";

// For addresses that belong to no page.
export default function UnknownAddress() {
  return (
    <main className="mx-auto max-w-xl p-4 py-16">
      <NotFound />
    </main>
  );
}
