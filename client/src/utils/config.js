const API_HOST = import.meta.env.VITE_API_URL;

if (!API_HOST) {
  throw new Error("VITE_API_URL environment variable is not configured.");
}

export const SERVER_URL = API_HOST.replace(/\/+$/, "");
export const API_URL = `${SERVER_URL}/api`;