const RAW_API_URL =
  (import.meta.env.VITE_API_URL as string | undefined)?.trim() ||
  "http://localhost:5000";

export const API_BASE_URL = RAW_API_URL.replace(/\/+$/, "");

export function apiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE_URL}${normalizedPath}`;
}

export function getToken(): string | null {
  return localStorage.getItem("token");
}

export function getStoredUser<T = Record<string, unknown>>(): T | null {
  try {
    const raw = localStorage.getItem("user");
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
}

export function setAuthSession(token: string, user: unknown): void {
  localStorage.setItem("token", token);
  localStorage.setItem("user", JSON.stringify(user));
}

export function clearAuthSession(): void {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  window.dispatchEvent(new Event("authSessionCleared"));
}

export class ApiError extends Error {
  status: number;

  constructor(message: string, status = 0) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

type ApiFetchOptions = RequestInit & {
  auth?: boolean;
  timeoutMs?: number;
};

export async function apiFetch<T = unknown>(
  path: string,
  options: ApiFetchOptions = {}
): Promise<T> {
  const { auth = true, timeoutMs = 30000, headers, body, signal, ...rest } =
    options;

  const token = getToken();
  if (auth && !token) {
    throw new ApiError("Please sign in to continue.", 401);
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);

  if (signal) {
    if (signal.aborted) {
      controller.abort();
    } else {
      signal.addEventListener("abort", () => controller.abort(), { once: true });
    }
  }

  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  const mergedHeaders = new Headers(headers);

  if (!isFormData && !mergedHeaders.has("Content-Type")) {
    mergedHeaders.set("Content-Type", "application/json");
  }

  if (auth && token && !mergedHeaders.has("Authorization")) {
    mergedHeaders.set("Authorization", `Bearer ${token}`);
  }

  try {
    const response = await fetch(apiUrl(path), {
      ...rest,
      body,
      headers: mergedHeaders,
      signal: controller.signal,
    });

    const contentType = response.headers.get("content-type") || "";
    let data: unknown = null;

    if (contentType.includes("application/json")) {
      data = await response.json().catch(() => null);
    } else {
      const text = await response.text().catch(() => "");
      data = text ? { message: text } : null;
    }

    if (!response.ok) {
      const serverMessage =
        data &&
        typeof data === "object" &&
        "message" in data &&
        typeof (data as { message?: unknown }).message === "string"
          ? (data as { message: string }).message
          : `Request failed (HTTP ${response.status}).`;

      if (
        response.status === 401 &&
        auth &&
        !path.includes("/api/auth/login") &&
        !path.includes("/api/auth/signup")
      ) {
        clearAuthSession();
      }

      throw new ApiError(serverMessage, response.status);
    }

    return data as T;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }

    if (error instanceof DOMException && error.name === "AbortError") {
      throw new ApiError(
        `Request timed out while contacting the AVEN server (${API_BASE_URL}). Please try again.`,
        408
      );
    }

    if (error instanceof TypeError) {
      throw new ApiError(
        `Unable to reach the AVEN server at ${API_BASE_URL}. Please ensure the backend server is running and accessible.`,
        0
      );
    }

    throw new ApiError(
      error instanceof Error ? error.message : "An unexpected network error occurred.",
      0
    );
  } finally {
    window.clearTimeout(timeoutId);
  }
}
