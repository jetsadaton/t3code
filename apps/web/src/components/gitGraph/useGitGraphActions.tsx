import { useAtomValue } from "@effect/atom-react";
import type {
  ContextMenuItem,
  EnvironmentId,
  ReviewCommitGraphCommit,
  VcsGraphAction,
} from "@t3tools/contracts";
import {
  type AtomCommandResult,
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { T, useGT } from "gt-react";
import { useState } from "react";

import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import {
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { toastManager } from "~/components/ui/toast";
import { namedClipboardTarget, writeTextToClipboard } from "~/hooks/useCopyToClipboard";
import { readLocalApi } from "~/localApi";
import { useAtomCommand } from "~/state/use-atom-command";
import { vcsEnvironment } from "~/state/vcs";

import type { RefBadge } from "./gitGraphLayout";

type Position = { readonly x: number; readonly y: number };
type MenuEntry = ContextMenuItem & { readonly run?: () => Promise<void> };

interface NamePrompt {
  readonly title: string;
  readonly initial: string;
  readonly submitLabel: string;
  readonly checkboxLabel?: string;
  readonly onSubmit: (name: string, checked: boolean) => Promise<void>;
}

const failureDetail = (error: unknown) =>
  typeof error === "object" &&
  error !== null &&
  "detail" in error &&
  typeof error.detail === "string"
    ? error.detail
    : error instanceof Error
      ? error.message
      : String(error);

/** Right-click menus and toolbar actions for the Git graph, VS Code Git Graph style. */
export function useGitGraphActions(props: {
  environmentId: EnvironmentId;
  cwd: string;
  /** Checked-out branch, or null when HEAD is detached. */
  currentBranch: string | null;
  onChanged: () => void;
}) {
  const { environmentId, cwd, currentBranch } = props;
  const gt = useGT();
  const canWrite = useAtomValue(vcsEnvironment.runGraphAction.permissionAtom(environmentId));
  const runGraphActionCommand = useAtomCommand(vcsEnvironment.runGraphAction, {
    reportFailure: false,
  });
  const switchRefCommand = useAtomCommand(vcsEnvironment.switchRef, { reportFailure: false });
  const pullCommand = useAtomCommand(vcsEnvironment.pull, { reportFailure: false });
  const [busy, setBusy] = useState<string | null>(null);
  const [prompt, setPrompt] = useState<NamePrompt | null>(null);

  /** Returns the failure detail, or null on success or interrupt. */
  const runTracked = async (
    label: string,
    run: () => Promise<AtomCommandResult<unknown, unknown>>,
    options?: { readonly quietFailure?: boolean; readonly successTitle?: string },
  ): Promise<string | null> => {
    setBusy(label);
    // Commands settle to a result instead of throwing, so no try/finally is needed.
    const result = await run();
    setBusy(null);
    props.onChanged();
    if (result._tag === "Success") {
      if (options?.successTitle) toastManager.add({ type: "success", title: options.successTitle });
      return null;
    }
    if (isAtomCommandInterrupted(result)) return null;
    const detail = failureDetail(squashAtomCommandFailure(result));
    if (!options?.quietFailure) {
      toastManager.add({
        type: "error",
        title: gt("{action} failed", { action: label }),
        description: detail,
      });
    }
    return detail;
  };

  const run = (label: string, action: VcsGraphAction, successTitle?: string) =>
    runTracked(
      label,
      () => runGraphActionCommand({ environmentId, input: { cwd, action } }),
      successTitle ? { successTitle } : {},
    );

  const confirm = (message: string, destructive = false) =>
    readLocalApi()?.dialogs.confirm(
      message,
      destructive ? { variant: "destructive" } : undefined,
    ) ?? Promise.resolve(false);

  const checkoutRef = (refName: string) =>
    runTracked(gt("Check out {ref}", { ref: refName }), () =>
      switchRefCommand({ environmentId, input: { cwd, refName } }),
    );

  const copy = (value: string, key: string, label: string, target: string): MenuEntry => ({
    id: `copy:${key}`,
    label,
    icon: "copy",
    run: async () => {
      await writeTextToClipboard(value, namedClipboardTarget(target));
    },
  });

  const intoCurrent = (ref: string, label: string, isCurrent: boolean): MenuEntry[] => {
    if (isCurrent) return [];
    const disabled = currentBranch === null;
    return [
      {
        id: `merge:${ref}`,
        label:
          currentBranch === null
            ? gt("Merge {ref} into current branch", { ref: label })
            : gt("Merge {ref} into {branch}", { ref: label, branch: currentBranch }),
        separatorBefore: true,
        disabled,
        run: async () => {
          if (
            await confirm(gt("Merge {ref} into {branch}?", { ref: label, branch: currentBranch }))
          ) {
            await run(gt("Merge {ref}", { ref: label }), { _tag: "merge", ref });
          }
        },
      },
      {
        id: `rebase:${ref}`,
        label:
          currentBranch === null
            ? gt("Rebase current branch onto {ref}", { ref: label })
            : gt("Rebase {branch} onto {ref}", { branch: currentBranch, ref: label }),
        disabled,
        run: async () => {
          if (
            await confirm(gt("Rebase {branch} onto {ref}?", { branch: currentBranch, ref: label }))
          ) {
            await run(gt("Rebase onto {ref}", { ref: label }), { _tag: "rebase", ref });
          }
        },
      },
    ];
  };

  const commitMenu = (commit: ReviewCommitGraphCommit, isHead: boolean): MenuEntry[] => {
    const short = commit.sha.slice(0, 7);
    const resetTo = (mode: "soft" | "mixed" | "hard"): MenuEntry => ({
      id: `reset:${mode}`,
      label: {
        soft: gt("Soft (keep changes staged)"),
        mixed: gt("Mixed (keep changes unstaged)"),
        hard: gt("Hard (discard changes)"),
      }[mode],
      destructive: mode === "hard",
      run: async () => {
        const values = { branch: currentBranch ?? "HEAD", sha: short, mode };
        if (
          await confirm(
            mode === "hard"
              ? gt("Reset {branch} to {sha} ({mode})? Uncommitted changes will be lost.", values)
              : gt("Reset {branch} to {sha} ({mode})?", values),
            mode === "hard",
          )
        ) {
          await run(gt("Reset to {sha}", { sha: short }), { _tag: "reset", sha: commit.sha, mode });
        }
      },
    });
    return [
      {
        id: "checkout-commit",
        label: gt("Check out this commit (detached)"),
        disabled: isHead,
        run: async () => {
          if (
            await confirm(
              gt("Check out {sha}? HEAD will be detached from any branch.", { sha: short }),
            )
          ) {
            await run(gt("Check out {ref}", { ref: short }), {
              _tag: "checkoutCommit",
              sha: commit.sha,
            });
          }
        },
      },
      {
        id: "create-branch",
        label: gt("Create branch here…"),
        run: async () =>
          setPrompt({
            title: gt("Create branch at {sha}", { sha: short }),
            initial: "",
            submitLabel: gt("Create branch"),
            checkboxLabel: gt("Check out the new branch"),
            onSubmit: async (name, checkout) => {
              await run(gt("Create branch {name}", { name }), {
                _tag: "createBranch",
                name,
                sha: commit.sha,
                checkout,
              });
            },
          }),
      },
      {
        id: "create-tag",
        label: gt("Create tag here…"),
        run: async () =>
          setPrompt({
            title: gt("Create tag at {sha}", { sha: short }),
            initial: "",
            submitLabel: gt("Create tag"),
            onSubmit: async (name) => {
              await run(gt("Create tag {name}", { name }), {
                _tag: "createTag",
                name,
                sha: commit.sha,
              });
            },
          }),
      },
      ...intoCurrent(commit.sha, short, isHead),
      {
        id: "cherry-pick",
        label: gt("Cherry-pick", { $context: "git command, menu item" }),
        disabled: currentBranch === null || isHead,
        run: async () => {
          if (
            await confirm(
              gt("Cherry-pick {sha} onto {branch}?", { sha: short, branch: currentBranch }),
            )
          ) {
            await run(gt("Cherry-pick {sha}", { sha: short }), {
              _tag: "cherryPick",
              sha: commit.sha,
            });
          }
        },
      },
      {
        id: "revert",
        label: gt("Revert", { $context: "git command, menu item" }),
        run: async () => {
          if (await confirm(gt("Create a commit that reverts {sha}?", { sha: short }))) {
            await run(gt("Revert {sha}", { sha: short }), { _tag: "revert", sha: commit.sha });
          }
        },
      },
      {
        id: "reset",
        label: gt("Reset {branch} to here", { branch: currentBranch ?? "HEAD" }),
        children: [resetTo("soft"), resetTo("mixed"), resetTo("hard")],
      },
      {
        ...copy(commit.sha, "commit hash", gt("Copy commit hash"), gt("commit hash")),
        separatorBefore: true,
      },
      copy(commit.subject, "subject", gt("Copy subject"), gt("subject")),
    ];
  };

  const deleteBranch = async (name: string) => {
    if (!(await confirm(gt("Delete branch {name}?", { name }), true))) return;
    const detail = await runTracked(
      gt("Delete {name}", { name }),
      () =>
        runGraphActionCommand({
          environmentId,
          input: { cwd, action: { _tag: "deleteBranch", name, force: false } },
        }),
      { quietFailure: true },
    );
    if (detail === null) return;
    if (!detail.includes("not fully merged")) {
      toastManager.add({
        type: "error",
        title: gt("Delete {name} failed", { name }),
        description: detail,
      });
      return;
    }
    if (
      await confirm(
        gt("{name} is not fully merged. Delete it anyway? Its commits may be lost.", { name }),
        true,
      )
    ) {
      await run(gt("Delete {name}", { name }), { _tag: "deleteBranch", name, force: true });
    }
  };

  const badgeMenu = (badge: RefBadge): MenuEntry[] => {
    switch (badge.kind) {
      case "head":
        return [];
      case "branch":
        return [
          {
            id: "checkout",
            label: gt("Check out {ref}", { ref: badge.name }),
            disabled: badge.isHead,
            run: async () => {
              await checkoutRef(badge.name);
            },
          },
          {
            id: "push",
            label: gt("Push", { $context: "git command, menu item" }),
            separatorBefore: true,
            run: async () => {
              await run(
                gt("Push {name}", { name: badge.name }),
                { _tag: "pushBranch", name: badge.name, force: false },
                gt("Pushed {name}", { name: badge.name }),
              );
            },
          },
          {
            id: "force-push",
            label: gt("Force push (with lease)"),
            destructive: true,
            run: async () => {
              if (
                await confirm(
                  gt("Force push {name}? Remote commits not in your branch are overwritten.", {
                    name: badge.name,
                  }),
                  true,
                )
              ) {
                await run(
                  gt("Force push {name}", { name: badge.name }),
                  { _tag: "pushBranch", name: badge.name, force: true },
                  gt("Pushed {name}", { name: badge.name }),
                );
              }
            },
          },
          ...(badge.isHead
            ? [
                {
                  id: "pull",
                  label: gt("Pull", { $context: "git command, menu item" }),
                  run: async () => {
                    await runTracked(gt("Pull {name}", { name: badge.name }), () =>
                      pullCommand({ environmentId, input: { cwd } }),
                    );
                  },
                },
              ]
            : []),
          ...intoCurrent(badge.name, badge.name, badge.isHead),
          {
            id: "rename",
            label: gt("Rename…"),
            separatorBefore: true,
            run: async () =>
              setPrompt({
                title: gt("Rename {name}", { name: badge.name }),
                initial: badge.name,
                submitLabel: gt("Rename", { $context: "verb, submit button" }),
                onSubmit: async (newName) => {
                  if (newName !== badge.name) {
                    await run(gt("Rename {name}", { name: badge.name }), {
                      _tag: "renameBranch",
                      name: badge.name,
                      newName,
                    });
                  }
                },
              }),
          },
          {
            id: "delete",
            label: gt("Delete branch"),
            destructive: true,
            disabled: badge.isHead,
            run: () => deleteBranch(badge.name),
          },
          ...badge.remotes.map((remote): MenuEntry => ({
            id: `delete-remote:${remote}`,
            label: gt("Delete {remote}/{name}", { remote, name: badge.name }),
            destructive: true,
            run: async () => {
              if (
                await confirm(
                  gt("Delete {remote}/{name} on the remote?", { remote, name: badge.name }),
                  true,
                )
              ) {
                await run(gt("Delete {remote}/{name}", { remote, name: badge.name }), {
                  _tag: "deleteRemoteBranch",
                  remote,
                  name: badge.name,
                });
              }
            },
          })),
          {
            ...copy(badge.name, "branch name", gt("Copy branch name"), gt("branch name")),
            separatorBefore: true,
          },
        ];
      case "remote": {
        const slash = badge.name.indexOf("/");
        const remote = badge.name.slice(0, slash);
        const name = badge.name.slice(slash + 1);
        return [
          {
            id: "checkout",
            label: gt("Check out {ref}", { ref: name }),
            run: async () => {
              // Like VS Code: land on the local branch, then bring it up to the remote.
              if ((await checkoutRef(badge.name)) === null) {
                await runTracked(gt("Pull {name}", { name }), () =>
                  pullCommand({ environmentId, input: { cwd } }),
                );
              }
            },
          },
          ...intoCurrent(badge.name, badge.name, false),
          {
            id: "delete-remote",
            label: gt("Delete remote branch"),
            separatorBefore: true,
            destructive: true,
            disabled: slash === -1,
            run: async () => {
              if (await confirm(gt("Delete {name} on the remote?", { name: badge.name }), true)) {
                await run(gt("Delete {name}", { name: badge.name }), {
                  _tag: "deleteRemoteBranch",
                  remote,
                  name,
                });
              }
            },
          },
          {
            ...copy(badge.name, "branch name", gt("Copy branch name"), gt("branch name")),
            separatorBefore: true,
          },
        ];
      }
      case "tag":
        return [
          {
            id: "push-tag",
            label: gt("Push tag"),
            run: async () => {
              await run(
                gt("Push tag {name}", { name: badge.name }),
                { _tag: "pushTag", name: badge.name },
                gt("Pushed tag {name}", { name: badge.name }),
              );
            },
          },
          {
            id: "delete-tag",
            label: gt("Delete tag"),
            destructive: true,
            run: async () => {
              if (
                await confirm(
                  gt("Delete tag {name}? A pushed tag stays on the remote.", { name: badge.name }),
                  true,
                )
              ) {
                await run(gt("Delete tag {name}", { name: badge.name }), {
                  _tag: "deleteTag",
                  name: badge.name,
                });
              }
            },
          },
          {
            ...copy(badge.name, "tag name", gt("Copy tag name"), gt("tag name")),
            separatorBefore: true,
          },
        ];
    }
  };

  const showMenu = async (entries: MenuEntry[], position: Position) => {
    const api = readLocalApi();
    if (!api || entries.length === 0 || busy !== null) return;
    const byId = new Map<string, MenuEntry>();
    const strip = (items: ReadonlyArray<MenuEntry>): ContextMenuItem[] =>
      items.map(({ run: action, children, ...item }) => {
        if (action) byId.set(item.id, { ...item, run: action });
        const writes = !item.id.startsWith("copy:");
        return {
          ...item,
          ...(writes && !canWrite ? { disabled: true } : {}),
          ...(children ? { children: strip(children as MenuEntry[]) } : {}),
        };
      });
    const items = strip(entries);
    const picked = await api.contextMenu.show(items, position);
    if (picked !== null) await byId.get(picked)?.run?.();
  };

  const dialog =
    prompt === null ? null : <NamePromptDialog prompt={prompt} onClose={() => setPrompt(null)} />;

  return {
    busy,
    canWrite,
    dialog,
    openCommitMenu: (commit: ReviewCommitGraphCommit, isHead: boolean, position: Position) =>
      showMenu(commitMenu(commit, isHead), position),
    openBadgeMenu: (badge: RefBadge, position: Position) => showMenu(badgeMenu(badge), position),
    fetch: () => run(gt("Fetch", { $context: "git command" }), { _tag: "fetch" }),
    pull: () =>
      runTracked(gt("Pull", { $context: "git command" }), () =>
        pullCommand({ environmentId, input: { cwd } }),
      ),
    push: () =>
      currentBranch === null
        ? Promise.resolve(null)
        : run(
            gt("Push {name}", { name: currentBranch }),
            { _tag: "pushBranch", name: currentBranch, force: false },
            gt("Pushed {name}", { name: currentBranch }),
          ),
    continueOperation: () =>
      run(gt("Continue", { $context: "git operation in progress" }), { _tag: "continueOperation" }),
    abortOperation: async () => {
      if (await confirm(gt("Abort and return to the state before it started?"), true)) {
        await run(gt("Abort", { $context: "git operation in progress" }), {
          _tag: "abortOperation",
        });
      }
    },
  };
}

function NamePromptDialog(props: { prompt: NamePrompt; onClose: () => void }) {
  const { prompt } = props;
  const gt = useGT();
  const [name, setName] = useState(prompt.initial);
  const [checked, setChecked] = useState(true);
  const trimmed = name.trim();
  // Mirrors the server's guard; git still rejects other invalid names with its own message.
  const valid = trimmed.length > 0 && !trimmed.startsWith("-") && !/\s/.test(trimmed);
  return (
    <Dialog open onOpenChange={(open) => !open && props.onClose()}>
      <DialogPopup>
        <form
          className="flex min-h-0 flex-col"
          onSubmit={(event) => {
            event.preventDefault();
            if (!valid) return;
            props.onClose();
            void prompt.onSubmit(trimmed, checked);
          }}
        >
          <DialogHeader>
            <DialogTitle>{prompt.title}</DialogTitle>
          </DialogHeader>
          <DialogPanel>
            <Input
              autoFocus
              aria-label={gt("Name")}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
            {prompt.checkboxLabel ? (
              <label className="mt-3 flex items-center gap-2 text-sm">
                <Checkbox checked={checked} onCheckedChange={(next) => setChecked(next === true)} />
                {prompt.checkboxLabel}
              </label>
            ) : null}
          </DialogPanel>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={props.onClose}>
              <T>Cancel</T>
            </Button>
            <Button type="submit" disabled={!valid}>
              {prompt.submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
