export async function liveKitRequest(path, session, { method = "GET", body } = {}) {
  if (!session?.access_token) throw new Error("Sign in to access the virtual classroom.");
  const response = await fetch(`/api${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${session.access_token}`,
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error || `Classroom request failed (${response.status}).`);
  return result;
}
