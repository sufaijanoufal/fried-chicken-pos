import { API_URL } from "./config";

let handlingUnauthorized = false;

export async function apiFetch(path, options = {}) {
  const token = localStorage.getItem("pos_token");

  const normalizedPath = path.startsWith("/")
    ? path
    : `/${path}`;

  const isFormData = options.body instanceof FormData;

  const headers = {
    ...(!isFormData && options.body
      ? { "Content-Type": "application/json" }
      : {}),
    ...options.headers,
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;

  try {
    response = await fetch(`${API_URL}${normalizedPath}`, {
      ...options,
      headers,
    });
  } catch {
    throw new Error(
      "Cannot connect to the POS server. Check your internet connection or backend server."
    );
  }

  const data = await response.json().catch(() => ({}));

  if (response.status === 401 && normalizedPath !== "/auth/login") {
    if (!handlingUnauthorized) {
      handlingUnauthorized = true;

      localStorage.removeItem("pos_token");
      localStorage.removeItem("pos_user");

      window.alert("Your session has expired. Please log in again.");

      window.dispatchEvent(new Event("pos:session-expired"));
    }

    throw new Error("Session expired. Please log in again.");
  }

  if (!response.ok) {
    throw new Error(data.message || "The request failed.");
  }

  return data;
}

export function resetUnauthorizedHandler() {
  handlingUnauthorized = false;
}