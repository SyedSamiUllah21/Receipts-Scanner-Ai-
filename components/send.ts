/** Calls our API and always resolves to either data or a readable error. */
export async function send<T>(url: string, method: string, body?: unknown): Promise<{ data: T; error?: undefined } | { data?: undefined; error: string }> {
  try {
    const form = body instanceof FormData;
    const res = await fetch(url, {
      method,
      headers: form || body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: form ? body : body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data) return { data };
    return { error: data?.error ?? (res.status === 413 ? 'This file is too large. Try a smaller one.' : 'Something went wrong. Please try again.') };
  } catch {
    return { error: 'No connection. Check your internet and try again.' };
  }
}
