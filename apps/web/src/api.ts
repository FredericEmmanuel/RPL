export const apiBase = (import.meta.env.VITE_API_URL ?? "http://localhost:3001/api").replace(/\/+$/, "");

export function apiOrigin(): string {
  try {
    const url = new URL(apiBase, window.location.origin);
    url.pathname = url.pathname.replace(/\/api\/?$/, "").replace(/\/+$/, "");
    url.search = "";
    url.hash = "";
    return url.origin + (url.pathname === "/" ? "" : url.pathname);
  } catch {
    return apiBase.replace(/\/api\/?$/, "");
  }
}
export class UnauthorizedError extends Error {}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  token = localStorage.getItem("studybuddy-token")
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body) {
    headers.set("Content-Type", "application/json");
  }
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }

  const response = await fetch(`${apiBase}${path}`, { ...options, headers });
  if (response.status === 204) {
    return undefined as T;
  }

  const result: { data?: T; error?: string } = await response.json();
  if (!response.ok) {
    if (response.status === 401) {
      localStorage.removeItem("studybuddy-token");
      window.dispatchEvent(new Event("studybuddy:unauthorized"));
      throw new UnauthorizedError(result.error ?? "Sesi masuk kedaluwarsa.");
    }
    throw new Error(result.error ?? "Permintaan tidak berhasil.");
  }
  if (!("data" in result)) {
    throw new Error("Respons dari server tidak valid.");
  }
  return result.data as T;
}
