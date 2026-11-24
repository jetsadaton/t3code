import type { GitStatus, GitStatusEntry } from "@pierre/trees";
import type { VcsStatusResult } from "@t3tools/contracts";

type ChangedFile = VcsStatusResult["workingTree"]["files"][number];

// Folders show the strongest status among their descendants, like VS Code.
const FOLDER_PRIORITY: Record<GitStatus, number> = {
  modified: 5,
  deleted: 4,
  added: 3,
  renamed: 2,
  untracked: 1,
  ignored: 0,
};

/** Maps working-tree changes (relative to `rootPath`) to tree entries relative to `cwd`. */
export function buildFileTreeGitStatus(input: {
  cwd: string;
  rootPath: string | undefined;
  files: readonly ChangedFile[];
  ignoredPaths: readonly string[];
  /** Git reports an untracked folder once, so its loaded children inherit its status. */
  treePaths: readonly string[];
}): GitStatusEntry[] {
  const root = (input.rootPath ?? input.cwd).replace(/\/$/, "");
  const cwd = input.cwd.replace(/\/$/, "");
  const prefix =
    cwd === root ? "" : cwd.startsWith(`${root}/`) ? `${cwd.slice(root.length + 1)}/` : null;
  const byPath = new Map<string, GitStatus>();
  for (const path of input.ignoredPaths) byPath.set(path, "ignored");
  if (prefix === null) return [...byPath].map(([path, status]) => ({ path, status }));

  const folders = new Map<string, GitStatus>();
  for (const file of input.files) {
    if (!file.path.startsWith(prefix)) continue;
    const status = file.status ?? "modified";
    const path = file.path.slice(prefix.length);
    if (!path) continue;
    byPath.set(path, status);
    const segments = path.replace(/\/$/, "").split("/");
    for (let index = 1; index < segments.length; index++) {
      const folder = `${segments.slice(0, index).join("/")}/`;
      const current = folders.get(folder);
      if (!current || FOLDER_PRIORITY[status] > FOLDER_PRIORITY[current]) {
        folders.set(folder, status);
      }
    }
  }
  for (const [folder, status] of folders) byPath.set(folder, status);
  const untrackedFolders = [...byPath]
    .filter(([path, status]) => status === "untracked" && path.endsWith("/"))
    .map(([path]) => path);
  if (untrackedFolders.length > 0) {
    for (const path of input.treePaths) {
      if (untrackedFolders.some((folder) => path !== folder && path.startsWith(folder))) {
        byPath.set(path, "untracked");
      }
    }
  }
  return [...byPath].map(([path, status]) => ({ path, status }));
}
