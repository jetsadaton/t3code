import { settlePromise } from "@t3tools/client-runtime/state/runtime";
import { useGT } from "gt-react";
import type { MouseEvent } from "react";

import { useTheme } from "~/hooks/useTheme";
import { writeTextToClipboard } from "~/hooks/useCopyToClipboard";
import { readLocalApi } from "~/localApi";
import { cn } from "~/lib/utils";

import { PierreEntryIcon } from "../chat/PierreEntryIcon";
import { PanelTabCloseButton } from "../ui/panel-tab-close-button";
import type { WorkspaceFileSurface } from "./fileTabGroup";

const fileName = (path: string) =>
  path.slice(Math.max(path.lastIndexOf("/"), path.lastIndexOf("\\")) + 1);

/** The second tab row inside the Files tab: one tab per open file. */
export function OpenFileTabs(props: {
  files: ReadonlyArray<WorkspaceFileSurface>;
  activeSurfaceId: string | null;
  pendingSurfaceIds: ReadonlySet<string>;
  onActivate: (surface: WorkspaceFileSurface) => void;
  onClose: (surfaces: ReadonlyArray<WorkspaceFileSurface>) => void;
}) {
  const { resolvedTheme } = useTheme();
  const gt = useGT();
  if (props.files.length === 0) return null;
  const showTabMenu = (event: MouseEvent, surface: WorkspaceFileSurface) => {
    const api = readLocalApi();
    if (!api) return;
    event.preventDefault();
    const index = props.files.indexOf(surface);
    const others = props.files.filter((file) => file !== surface);
    const toRight = props.files.slice(index + 1);
    const saved = props.files.filter((file) => !props.pendingSurfaceIds.has(file.id));
    void settlePromise(async () => {
      const clicked = await api.contextMenu.show(
        [
          { id: "close", label: gt("Close", { $context: "verb, closes a file tab" }) },
          { id: "close-others", label: gt("Close Others"), disabled: others.length === 0 },
          { id: "close-right", label: gt("Close to the Right"), disabled: toRight.length === 0 },
          { id: "close-saved", label: gt("Close Saved"), disabled: saved.length === 0 },
          { id: "close-all", label: gt("Close All") },
          { id: "copy-path", label: gt("Copy Relative Path"), separatorBefore: true },
        ],
        { x: event.clientX, y: event.clientY },
      );
      if (clicked === "close") props.onClose([surface]);
      else if (clicked === "close-others") props.onClose(others);
      else if (clicked === "close-right") props.onClose(toRight);
      else if (clicked === "close-saved") props.onClose(saved);
      else if (clicked === "close-all") props.onClose(props.files);
      else if (clicked === "copy-path" && surface.kind === "file")
        await writeTextToClipboard(surface.relativePath);
    });
  };
  return (
    <div
      role="tablist"
      aria-label={gt("Open files")}
      className="flex shrink-0 overflow-x-auto border-b bg-muted/30 text-xs"
    >
      {props.files.map((surface) => {
        if (surface.kind !== "file") return null;
        const active = surface.id === props.activeSurfaceId;
        const pending = props.pendingSurfaceIds.has(surface.id);
        return (
          <div
            key={surface.id}
            onContextMenu={(event) => showTabMenu(event, surface)}
            onAuxClick={(event) => {
              if (event.button === 1) props.onClose([surface]);
            }}
            className={cn(
              "group/tab flex shrink-0 items-center gap-1.5 border-r py-1 pl-2.5 pr-1.5",
              active
                ? "-mb-px border-b-2 border-b-primary bg-background text-foreground"
                : "text-muted-foreground hover:bg-accent/50",
            )}
          >
            <button
              type="button"
              role="tab"
              aria-selected={active}
              className="flex cursor-pointer items-center gap-1.5"
              onClick={() => props.onActivate(surface)}
            >
              <PierreEntryIcon
                pathValue={surface.relativePath}
                kind="file"
                theme={resolvedTheme}
                className="size-3"
              />
              <span className="max-w-40 truncate">{fileName(surface.relativePath)}</span>
            </button>
            <PanelTabCloseButton
              label={gt("Close {name}", { name: fileName(surface.relativePath) })}
              onClick={() => props.onClose([surface])}
            >
              {pending ? <span className="size-1.5 rounded-full bg-foreground/70" /> : null}
            </PanelTabCloseButton>
          </div>
        );
      })}
    </div>
  );
}
