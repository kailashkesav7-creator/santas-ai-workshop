/* Deployment config. For production, set API_BASE to your deployed backend URL (no trailing slash).
   "" = same origin (when the backend serves the frontend locally). */
window.CONFIG = Object.freeze({
  API_BASE: "https://christmas-special-1.onrender.com",
  REQUEST_TIMEOUT_MS: 20000,
  NAME_MAX: 24
});
