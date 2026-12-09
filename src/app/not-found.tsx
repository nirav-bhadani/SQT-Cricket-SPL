import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <main className="shell empty">
      <p className="eyebrow">404</p>
      <h1 className="step-h" style={{ marginTop: 12 }}>
        No ball here
      </h1>
      <p className="hint">This page doesn’t exist.</p>
      <Link className="icon-btn" href="/">
        Go to the live score
      </Link>
    </main>
  );
}
