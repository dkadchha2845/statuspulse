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

/**
 * Shared axios instance. Requests go to /api on the same origin (Vite proxy in
 * development, Vercel rewrite in production), and the browser sends the login
 * cookie automatically.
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
