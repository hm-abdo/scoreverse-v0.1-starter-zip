import "server-only";
import { currentUser, type User } from "./auth";

/** Route handlers do not get the same-origin check that server actions have, so it is done here. */
export async function guard(request: Request): Promise<{ user: User } | { response: Response }> {
  if (request.method !== "GET") {
    const origin = request.headers.get("origin");
    const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
    if (!origin || !URL.canParse(origin) || new URL(origin).host !== host) return { response: Response.json({ error: "Request refused." }, { status: 403 }) };
  }
  const user = await currentUser();
  return user ? { user } : { response: Response.json({ error: "Your session has ended. Sign in again." }, { status: 401 }) };
}
export const problem = (error: string, status = 400) => Response.json({ error }, { status });
