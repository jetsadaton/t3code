import { useAtomValue } from "@effect/atom-react";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import {
  isAtomCommandInterrupted,
  squashAtomCommandFailure,
} from "@t3tools/client-runtime/state/runtime";
import { msg, T, useGT, useMessages } from "gt-react";
import { useState } from "react";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "~/components/ui/dialog";
import { Spinner } from "~/components/ui/spinner";
import { toastManager } from "~/components/ui/toast";
import { mcpAppEnvironment } from "~/state/mcpApps";
import { useEnvironmentQuery } from "~/state/query";
import { useAtomCommand } from "~/state/use-atom-command";

const STATUS_BADGE = {
  connected: { variant: "success", label: msg("connected", { $context: "MCP server status" }) },
  pending: { variant: "info", label: msg("connecting", { $context: "MCP server status" }) },
  failed: { variant: "error", label: msg("failed", { $context: "MCP server status" }) },
  "needs-auth": { variant: "warning", label: msg("needs auth", { $context: "MCP server status" }) },
  disabled: { variant: "outline", label: msg("disabled", { $context: "MCP server status" }) },
} as const;

const failureMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** `/mcp`: the live session's MCP servers, with reconnect and enable/disable. */
export function McpServersDialog(props: {
  environmentId: EnvironmentId;
  threadId: ThreadId;
  onClose: () => void;
}) {
  const { environmentId, threadId } = props;
  const gt = useGT();
  const m = useMessages();
  const query = useEnvironmentQuery(
    mcpAppEnvironment.listServersQuery({ environmentId, input: { threadId } }),
  );
  const controlServer = useAtomCommand(mcpAppEnvironment.controlServer, { reportFailure: false });
  const canControl = useAtomValue(mcpAppEnvironment.controlServer.permissionAtom(environmentId));
  const [busy, setBusy] = useState<string | null>(null);
  const servers = query.data?.servers ?? null;
  const error = query.failure instanceof Error ? query.failure.message : query.error;

  const control = async (server: string, enabled?: boolean) => {
    setBusy(server);
    const result = await controlServer({
      environmentId,
      input: { threadId, server, ...(enabled === undefined ? {} : { enabled }) },
    });
    if (result._tag !== "Success" && !isAtomCommandInterrupted(result)) {
      toastManager.add({
        type: "error",
        title: `${server} failed`,
        description: failureMessage(squashAtomCommandFailure(result)),
      });
    }
    setBusy(null);
    query.refresh();
  };

  return (
    <Dialog open onOpenChange={(open) => !open && props.onClose()}>
      <DialogPopup className="max-w-xl">
        <DialogHeader>
          <DialogTitle>
            <T>MCP servers</T>
          </DialogTitle>
          <DialogDescription>
            {servers === null
              ? gt("Reading this thread's session…")
              : gt("{connected} of {total} connected", {
                  connected: servers.filter((server) => server.status === "connected").length,
                  total: servers.length,
                })}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel>
          {error !== null ? (
            <p className="text-destructive-foreground text-sm">{error}</p>
          ) : servers === null ? (
            <Spinner />
          ) : (
            <ul className="flex flex-col divide-y">
              {servers.map((server) => {
                const badge = STATUS_BADGE[server.status];
                const disabled = server.status === "disabled";
                return (
                  <li key={server.name} className="flex items-center gap-2 py-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium text-sm">{server.name}</span>
                        <Badge variant={badge.variant}>{m(badge.label)}</Badge>
                      </div>
                      <p className="truncate text-muted-foreground text-xs">
                        {server.error ??
                          [server.scope, server.toolCount > 0 ? `${server.toolCount} tools` : null]
                            .filter(Boolean)
                            .join(" · ")}
                      </p>
                    </div>
                    {busy === server.name ? <Spinner /> : null}
                    {!disabled ? (
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={!canControl || busy !== null}
                        onClick={() => void control(server.name)}
                      >
                        <T>Reconnect</T>
                      </Button>
                    ) : null}
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={!canControl || busy !== null}
                      onClick={() => void control(server.name, disabled)}
                    >
                      {disabled
                        ? gt("Enable", { $context: "verb, MCP server" })
                        : gt("Disable", { $context: "verb, MCP server" })}
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
        </DialogPanel>
        <DialogFooter>
          <Button variant="outline" disabled={query.isPending} onClick={query.refresh}>
            <T>Refresh</T>
          </Button>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  );
}
