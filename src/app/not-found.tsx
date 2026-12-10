import Link from "next/link";
import { Logo } from "@/components/Logo";

export default function NotFound() {
  return (
    <main className="min-h-screen grid place-items-center p-6 text-center bg-bg">
      <div>
        <div className="mx-auto mb-4 w-16 opacity-90">
          <Logo size={64} />
        </div>
        <h1 className="font-display text-2xl font-bold mb-1">Signal lost</h1>
        <p className="text-ink-muted mb-5">This page isn&apos;t part of your body&apos;s feed.</p>
        <Link href="/feed" className="btn-pulse">Back to your feed</Link>
      </div>
    </main>
  );
}
