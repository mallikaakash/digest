export async function localFetch(url: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  const send = () => fetch(url, { ...init, headers });
  const secret = sessionStorage.getItem("digest-secret");
  if (secret) headers.set("Authorization", "Bearer " + secret);
  const response = await send();
  if (response.status !== 401) return response;
  const token = window.prompt("Enter the instance secret for this tab");
  if (!token) return response;
  headers.set("Authorization", "Bearer " + token);
  const retry = await send();
  if (retry.status !== 401) sessionStorage.setItem("digest-secret", token);
  return retry;
}

export async function requestJson<T>(path: string, body?: unknown, method = "POST"): Promise<T> {
  const form = body instanceof FormData;
  const response = await localFetch("/api/v1/" + path, {
    method,
    headers: form ? {} : { "Content-Type": "application/json" },
    body: form ? body : JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || "Request failed");
  return data;
}
