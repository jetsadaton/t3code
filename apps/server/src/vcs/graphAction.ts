import type { VcsGraphAction, VcsGraphOperation } from "@t3tools/contracts";

/** Git dir entries that mark an operation stopped mid-way, checked in this order. */
export const GRAPH_OPERATION_MARKERS: ReadonlyArray<readonly [string, VcsGraphOperation]> = [
  ["rebase-merge", "rebase"],
  ["rebase-apply", "rebase"],
  ["MERGE_HEAD", "merge"],
  ["CHERRY_PICK_HEAD", "cherry-pick"],
  ["REVERT_HEAD", "revert"],
];

export type GraphActionArgs = { readonly args: ReadonlyArray<string> } | { readonly error: string };

/** Maps a Git Graph action to one git argv. Pushes need `remote`; continue/abort need `operation`. */
export function graphActionArgs(
  action: VcsGraphAction,
  context: { readonly remote: string | null; readonly operation: VcsGraphOperation | null },
): GraphActionArgs {
  const needRemote = (args: (remote: string) => ReadonlyArray<string>): GraphActionArgs =>
    context.remote === null
      ? { error: "This repository has no remote." }
      : { args: args(context.remote) };
  const needOperation = (flag: string): GraphActionArgs =>
    context.operation === null
      ? { error: "No merge, rebase, cherry-pick, or revert is in progress." }
      : { args: [context.operation, flag] };

  switch (action._tag) {
    case "checkoutCommit":
      return { args: ["checkout", "--detach", action.sha] };
    case "createBranch":
      return {
        args: action.checkout
          ? ["switch", "-c", action.name, action.sha]
          : ["branch", action.name, action.sha],
      };
    case "renameBranch":
      return { args: ["branch", "-m", action.name, action.newName] };
    case "deleteBranch":
      return { args: ["branch", action.force ? "-D" : "-d", action.name] };
    case "pushBranch":
      return needRemote((remote) => [
        "push",
        "--set-upstream",
        ...(action.force ? ["--force-with-lease"] : []),
        remote,
        `refs/heads/${action.name}:refs/heads/${action.name}`,
      ]);
    case "deleteRemoteBranch":
      return { args: ["push", action.remote, "--delete", `refs/heads/${action.name}`] };
    case "createTag":
      return { args: ["tag", action.name, action.sha] };
    case "deleteTag":
      return { args: ["tag", "-d", action.name] };
    case "pushTag":
      return needRemote((remote) => ["push", remote, `refs/tags/${action.name}`]);
    case "merge":
      return { args: ["merge", "--no-edit", action.ref] };
    case "rebase":
      return { args: ["rebase", action.ref] };
    case "cherryPick":
      return { args: ["cherry-pick", action.sha] };
    case "revert":
      return { args: ["revert", "--no-edit", action.sha] };
    case "reset":
      return { args: ["reset", `--${action.mode}`, action.sha] };
    case "fetch":
      return { args: ["fetch", "--all", "--prune"] };
    case "continueOperation":
      return needOperation("--continue");
    case "abortOperation":
      return needOperation("--abort");
  }
}
