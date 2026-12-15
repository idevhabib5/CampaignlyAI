/**
 * Browser fetch helper for authenticated APIs.
 * Retries transient 401/503 after Google sign-in while the session/DB settles.
 */

const RETRYABLE = new Set([401, 503]);

function wait(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type AuthedFetchOptions = RequestInit & {
  retries?: number;
  retryDelayMs?: number;
  /** Called when retries are exhausted on 401. Default: redirect to /login. */
  onUnauthorized?: () => void;
};

export async function fetchAuthed(
  input: RequestInfo | URL,
  init: AuthedFetchOptions = {},
): Promise<Response> {
  const {
    retries = 5,
    retryDelayMs = 500,
    onUnauthorized = () => {
      window.location.replace("/login");
    },
    ...rest
  } = init;

  let last: Response | undefined;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    last = await fetch(input, {
      ...rest,
      credentials: rest.credentials ?? "same-origin",
      cache: rest.cache ?? "no-store",
    });
    // Retry 503 (workspace preparing) and transient 401; never treat 503 as logout.
    if (!RETRYABLE.has(last.status) || attempt === retries) {
      break;
    }
    await wait(retryDelayMs * (attempt + 1));
  }

  if (!last) throw new Error("Request failed");
  if (last.status === 401) {
    onUnauthorized();
  }
  return last;
}
