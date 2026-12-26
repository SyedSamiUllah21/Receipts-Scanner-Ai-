'use client';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="card narrow">
      <h1>This page could not load</h1>
      <p className="lead">Your saved claims are not affected.</p>
      <button className="btn primary" onClick={reset}>Try again</button>
    </div>
  );
}
