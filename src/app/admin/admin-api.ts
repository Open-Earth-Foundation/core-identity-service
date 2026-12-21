/** Calls the admin API from an admin page. Throws an AdminApiError on failure. */
export async function adminRequest<T>(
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
    throw new AdminApiError(
      json.error?.message ?? `The request failed (${res.status}).`,
      json.error?.issues ?? [],
    );
  }
  return json.data as T;
}

export class AdminApiError extends Error {
  constructor(
    message: string,
    /** Validation problems, by field (the first path element). */
    readonly issues: { path: (string | number)[]; message: string }[],
  ) {
    super(message);
  }
}
