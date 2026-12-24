/** One request to the server. extra adds headers, such as a sign-in token. */
export const ask = async (method: string, path: string, body?: unknown, token?: string, extra?: Record<string, string>) => {
  const res = await fetch(path, {
    method,
    headers: { ...(method !== 'GET' && { 'content-type': 'application/json' }), ...(token && { 'x-supportium-chat': token }), ...extra },
    ...(method !== 'GET' && { body: JSON.stringify(body ?? {}) }),
  }).catch(() => {
    throw new Error('Supportium cannot be reached. Is it still running?');
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path.includes('/api/owner')) dispatchEvent(new Event('signed-out'));
  if (!res.ok) throw Object.assign(new Error(data.error ?? 'Something went wrong.'), { status: res.status });
  return data;
};
