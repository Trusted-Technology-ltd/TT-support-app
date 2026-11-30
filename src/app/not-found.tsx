import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-lg px-5 py-16">
      <h1 className="font-display text-3xl">That page isn&apos;t here</h1>
      <Link href="/tickets" className="mt-4 inline-block font-semibold text-teal-dark">
        Back to tickets
      </Link>
    </div>
  );
}
