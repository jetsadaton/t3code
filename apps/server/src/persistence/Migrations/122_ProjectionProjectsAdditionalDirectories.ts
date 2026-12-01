import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

// JSON array of absolute paths; empty means a single-folder project.
// Fork builds once ran this as migration 81 or 99, so the column may already exist.
export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const columns = yield* sql<{ readonly name: string }>`PRAGMA table_info(projection_projects)`;
  if (columns.some((column) => column.name === "additional_directories_json")) return;
  yield* sql`
    ALTER TABLE projection_projects
    ADD COLUMN additional_directories_json TEXT NOT NULL DEFAULT '[]'
  `;
});
