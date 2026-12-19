import { rejectUnauthorizedMutation } from "@/lib/auth/instance-secret";
import { guide, explain } from "@/lib/study/guide";
import { LlmNotConfiguredError } from "@/lib/llm/config";
import { LlmCompletionError } from "@/lib/llm/complete-chat";
type Context = { params: Promise<{ id: string }> };
export async function GET(_: Request, c: Context) {
  return Response.json(guide((await c.params).id));
}
export async function POST(req: Request, c: Context) {
  const denied = rejectUnauthorizedMutation(req);
  if (denied) return denied;
  try {
    return Response.json(await explain((await c.params).id, (await req.json()).key));
  } catch (e) {
    return Response.json(
      {
        error: {
          message:
            e instanceof LlmNotConfiguredError || e instanceof LlmCompletionError
              ? e.message
              : "Could not verify the explanation’s sources. Retry or reload the guide.",
        },
      },
      { status: 422 },
    );
  }
}
