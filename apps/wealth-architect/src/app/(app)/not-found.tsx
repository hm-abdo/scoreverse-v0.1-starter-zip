import Link from "next/link";
export default function NotFound() {
  return (
    <div className="py-16">
      <h1 className="text-2xl font-semibold">Not found</h1>
      <p className="mt-2 text-soft">This record does not exist or has been deleted.</p>
      <Link href="/" className="btn btn-main mt-6">Go to the dashboard</Link>
    </div>
  );
}
