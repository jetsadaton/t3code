import * as NodePath from "node:path";

import { PROJECT_TRACKED_FOLDERS_MAX } from "@t3tools/contracts";
import * as Effect from "effect/Effect";
import * as SqlClient from "effect/sql/SqlClient";

const NAME_MAX = 128;

interface StoredFolder {
  readonly path: string;
  readonly name: string;
  readonly discovered?: boolean;
}

const parseArray = (json: string | null): ReadonlyArray<unknown> => {
  try {
    const value: unknown = JSON.parse(json ?? "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
};

/** Contains `workspaceRoot`, or is it: ProjectService refuses to track such a folder. */
const containsRoot = (folder: string, workspaceRoot: string) => {
  const relative = NodePath.relative(folder, workspaceRoot);
  return (
    relative === "" ||
    (relative !== ".." &&
      !relative.startsWith(`..${NodePath.sep}`) &&
      !NodePath.isAbsolute(relative))
  );
};

/** Appends the fork's extra folders to the tracked ones, as folders someone added. */
const mergeAdditionalDirectories = (input: {
  readonly workspaceRoot: string;
  readonly trackedFoldersJson: string | null;
  readonly additionalDirectoriesJson: string | null;
}): ReadonlyArray<StoredFolder> => {
  const tracked = parseArray(input.trackedFoldersJson) as ReadonlyArray<StoredFolder>;
  const merged = [...tracked];
  const seen = new Set(tracked.map((folder) => folder.path));
  for (const entry of parseArray(input.additionalDirectoriesJson)) {
    if (merged.length >= PROJECT_TRACKED_FOLDERS_MAX) break;
    if (typeof entry !== "string") continue;
    const path = entry.trim();
    if (path === "" || !NodePath.isAbsolute(path) || seen.has(path)) continue;
    if (containsRoot(path, input.workspaceRoot)) continue;
    const name = (NodePath.basename(path) || path).slice(0, NAME_MAX);
    merged.push({ path, name });
    seen.add(path);
  }
  return merged;
};

// The fork kept extra folders in additional_directories_json; upstream's trackedFolders replaced it.
export default Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  const rows = yield* sql<{
    readonly projectId: string;
    readonly workspaceRoot: string;
    readonly trackedFolders: string | null;
    readonly additionalDirectories: string | null;
  }>`
    SELECT
      project_id AS "projectId",
      workspace_root AS "workspaceRoot",
      tracked_folders_json AS "trackedFolders",
      additional_directories_json AS "additionalDirectories"
    FROM projection_projects
    WHERE additional_directories_json IS NOT NULL AND additional_directories_json <> '[]'
  `;
  for (const row of rows) {
    const trackedFolders = mergeAdditionalDirectories({
      workspaceRoot: row.workspaceRoot,
      trackedFoldersJson: row.trackedFolders,
      additionalDirectoriesJson: row.additionalDirectories,
    });
    yield* sql`
      UPDATE projection_projects
      SET tracked_folders_json = ${JSON.stringify(trackedFolders)},
        additional_directories_json = '[]'
      WHERE project_id = ${row.projectId}
    `;
  }
});
