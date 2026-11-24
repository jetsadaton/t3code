import { describe, expect, it } from "vite-plus/test";

import { buildFileTreeGitStatus } from "./fileTreeGitStatus";

const file = (path: string, status?: "added" | "modified" | "untracked" | "deleted") => ({
  path,
  insertions: 0,
  deletions: 0,
  ...(status ? { status } : {}),
});

describe("buildFileTreeGitStatus", () => {
  it("maps checkout-relative changes into the tree with VS Code folder propagation", () => {
    const entries = buildFileTreeGitStatus({
      cwd: "/repo/apps/web",
      rootPath: "/repo",
      files: [
        file("apps/web/src/a.ts", "untracked"),
        file("apps/web/src/b.ts", "modified"),
        file("apps/web/new/", "untracked"),
        file("apps/server/x.ts", "modified"),
      ],
      ignoredPaths: ["dist/"],
      treePaths: ["src/", "src/a.ts", "new/", "new/inner.ts", "dist/"],
    });
    expect(Object.fromEntries(entries.map((entry) => [entry.path, entry.status]))).toEqual({
      "dist/": "ignored",
      "src/a.ts": "untracked",
      "src/b.ts": "modified",
      "src/": "modified",
      "new/": "untracked",
      "new/inner.ts": "untracked",
    });
  });

  it("keeps only ignored entries when cwd is outside the checkout", () => {
    expect(
      buildFileTreeGitStatus({
        cwd: "/elsewhere",
        rootPath: "/repo",
        files: [file("a.ts", "modified")],
        ignoredPaths: [],
        treePaths: [],
      }),
    ).toEqual([]);
  });
});
