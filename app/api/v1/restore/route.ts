import { restoreIndex } from "@/lib/indexing/portable";
import { rejectUnauthorizedMutation } from "@/lib/auth/instance-secret";
import { apiError } from "@/lib/api/errors";
export async function POST(req: Request) {
  const denied = rejectUnauthorizedMutation(req);
  if (denied) return denied;
  try {
    if (Number(req.headers.get("content-length")) > 32000000) throw Error();
    const form = await req.formData();
    async function read(name: string) {
      const file = form.get(name);
      if (!(file instanceof File) || file.size > 24000000) throw Error();
      return (await file.text()).trim();
    }
    return Response.json({
      id: restoreIndex(
        await read("manifest.json"),
        await read("blocks.jsonl"),
        await read("claims.json"),
      ),
    });
  } catch {
    return apiError(
      422,
      "restore_failed",
      "Choose manifest.json, blocks.jsonl and claims.json from one revision. Existing papers cannot be overwritten.",
    );
  }
}
