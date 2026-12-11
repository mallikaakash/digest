import { checkDatabaseHealth } from "../lib/db/health";
import { closeDb } from "../db";

async function main(): Promise<void> {
  const health = await checkDatabaseHealth();
  if (!health.ok) {
    console.error("assert-pgvector: database not ok:", health.error);
    process.exit(1);
  }
  if (!health.pgvector) {
    console.error("assert-pgvector: vector extension not installed");
    process.exit(1);
  }
  console.log("assert-pgvector: ok");
}

main()
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => closeDb());