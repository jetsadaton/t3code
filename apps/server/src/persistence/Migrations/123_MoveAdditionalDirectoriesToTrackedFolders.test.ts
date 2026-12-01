import { assert, it } from "@effect/vitest";
import * as NodeSqliteClient from "@t3tools/shared/nodeSqliteClient";
import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

import { runMigrations } from "../Migrations.ts";

const layer = it.layer(NodeSqliteClient.layer({ filename: ":memory:" }));

layer("123_MoveAdditionalDirectoriesToTrackedFolders", (it) => {
  it.effect("moves extra folders into tracked folders, skipping ones it cannot track", () =>
    Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      yield* runMigrations({ toMigrationInclusive: 122 });
      const tracked = [{ path: "/repos/app/packages/ui", name: "ui", discovered: true }];
      yield* sql`
        INSERT INTO projection_projects
          (project_id, title, workspace_root, scripts_json, created_at, updated_at,
           tracked_folders_json, additional_directories_json)
        VALUES ('app', 'app', '/repos/app', '[]', '2026-11-01', '2026-11-01',
          ${JSON.stringify(tracked)},
          ${JSON.stringify(["/repos/api", "/repos/app/packages/ui", "/repos/app", "/repos", "/repos/api"])})
      `;
      yield* runMigrations();
      const rows = yield* sql<{
        readonly tracked_folders_json: string;
        readonly additional_directories_json: string;
      }>`SELECT tracked_folders_json, additional_directories_json FROM projection_projects`;
      assert.deepStrictEqual(JSON.parse(rows[0]!.tracked_folders_json), [
        ...tracked,
        { path: "/repos/api", name: "api" },
      ]);
      assert.strictEqual(rows[0]!.additional_directories_json, "[]");
    }),
  );
});
