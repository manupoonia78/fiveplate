import Link from "next/link";
export default function NotFound() {
  return (
    <main className="min-h-screen grid place-items-center p-6 text-center bg-bg">
      <div>
        <div className="text-6xl mb-3">🍽️</div>
        <h1 className="font-display text-2xl font-bold mb-1">Page not found</h1>
        <p className="text-ink-muted mb-5">The plate you're looking for has already been eaten.</p>
        <Link href="/feed" className="btn-amber">Back to feed</Link>
      </div>
    </main>
  );
}
