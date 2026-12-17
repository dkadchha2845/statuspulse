import axios from 'axios';

/**
 * Error thrown by every API call, so components only deal with one error shape:
 * `status` (HTTP status, 0 = network error), `code`, `message`, `details`.
 */
export class ApiRequestError extends Error {
  constructor({ status, code, message, details }) {
    super(message);
    this.name = 'ApiRequestError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

let unauthorizedHandler = null;

/**
 * Lets the AuthProvider react when any request returns 401 (e.g. the login
 * cookie expired): it logs the user out so they are sent to the login page.
 */
export function setUnauthorizedHandler(handler) {
  unauthorizedHandler = handler;
}

/**
 * Shared axios instance. Requests go to /api on the same origin (the Vite proxy in
 * development; in production Express serves the app itself), so the browser sends
 * the login cookie automatically.
 */
const api = axios.create({
  baseURL: '/api',
  withCredentials: true,
  timeout: 15_000,
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    // Requests cancelled on purpose (component unmounted) are not real errors.
    if (axios.isCancel(error)) return Promise.reject(error);

    const status = error.response?.status ?? 0;
    const body = error.response?.data?.error;

    // `skipAuthRedirect` is set on auth calls where a 401 is an expected answer
    // ("not logged in", "wrong password"), not an expired session.
    if (status === 401 && !error.config?.skipAuthRedirect) unauthorizedHandler?.();

    return Promise.reject(
      new ApiRequestError({
        status,
        code: body?.code ?? (status === 0 ? 'NETWORK_ERROR' : 'UNKNOWN_ERROR'),
        message:
          body?.message ??
          (status === 0
            ? 'Cannot reach the server. Check your connection.'
            : 'Something went wrong'),
        details: body?.details,
      }),
    );
  },
);

export default api;
