/**
 * Calls OpenEarth Identity's own API from one of its pages, with the session
 * cookie: the admin API from the admin pages, the developer API from the
 * developer pages. Throws an ApiError on failure.
 */
export async function apiRequest<T>(
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  path: string,
  body?: unknown,
): Promise<T> {
  const res = await fetch(path, {
    method,
    credentials: "include",
    headers:
      body === undefined ? undefined : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (res.status === 204) return undefined as T;
  const json = (await res.json().catch(() => ({}))) as {
    data?: T;
    error?: {
      message?: string;
      issues?: { path: (string | number)[]; message: string }[];
    };
  };
  if (!res.ok) {
    throw new ApiError(
      json.error?.message ?? `The request failed (${res.status}).`,
      json.error?.issues ?? [],
    );
  }
  return json.data as T;
}

export class ApiError extends Error {
  constructor(
    message: string,
    /** Validation problems, by field (the first path element). */
    readonly issues: { path: (string | number)[]; message: string }[],
  ) {
    super(message);
  }
}
