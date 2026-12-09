let csrf = '';

export async function api(path, { method = 'GET', body } = {}) {
  let response;
  try {
    response = await fetch(`/api${path}`, {
    method,
    credentials: 'same-origin',
    headers: { ...(body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), ...(method !== 'GET' ? { 'X-CSRF-Token': csrf } : {}) },
    ...(body ? { body: body instanceof FormData ? body : JSON.stringify(body) } : {}),
    });
  } catch {
    throw new Error('Cannot connect to SkillUp. Check your connection and try again.');
  }
  const data = await response.json().catch(() => null);
  if (!data || !response.ok) {
    const local = import.meta.env.DEV;
    throw new Error(data?.error || (local
      ? 'The PHP API is not responding. Run npm run api in a separate terminal, then try again.'
      : 'The service is temporarily unavailable. Please try again later.'));
  }
  if (data.csrf) csrf = data.csrf;
  return data;
}
