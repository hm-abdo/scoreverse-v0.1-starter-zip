"use client";
export default function ErrorPage({ retry }: { error: Error; retry: () => void }) {
  return (
    <div className="py-16">
      <h1 className="text-2xl font-semibold">This page could not be loaded</h1>
      <p className="mt-2 max-w-[60ch] text-soft">Your data has not been changed. If this keeps happening, check the server log and the database connection.</p>
      <button className="btn btn-main mt-6" onClick={() => retry()}>Load again</button>
    </div>
  );
}
