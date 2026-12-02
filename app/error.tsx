'use client';
export default function ErrorPage({ reset }: { reset: () => void }) { return <main className="unavailable"><h1>We couldn’t open this memory.</h1><p>Please check your connection and try again.</p><button className="button primary" onClick={reset}>Try again</button></main>; }
