/** Headers for mutating API routes when the dev server expects INSTANCE_SECRET. */
export function mutationHeaders(): Record<string, string> {
  const secret =
    process.env.E2E_INSTANCE_SECRET?.trim() || process.env.INSTANCE_SECRET?.trim();
  if (!secret) {
    return {};
  }
  return { Authorization: `Bearer ${secret}` };
}