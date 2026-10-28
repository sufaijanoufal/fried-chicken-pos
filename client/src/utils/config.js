const API_HOST =
  import.meta.env.VITE_API_URL ||
  `${window.location.protocol}//${window.location.hostname}:5001`;

export const SERVER_URL = API_HOST;
export const API_URL = `${API_HOST}/api`;