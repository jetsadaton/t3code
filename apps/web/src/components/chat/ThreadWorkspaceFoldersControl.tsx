import { scopeProjectRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ProjectId } from "@t3tools/contracts";
import { T, useGT } from "gt-react";
import { FolderPlusIcon } from "lucide-react";

import { useProject } from "~/state/entities";

import { CheckoutRepositories } from "../settings/ProjectRepositoriesSettings";
import { Popover, PopoverPopup, PopoverTitle, PopoverTrigger } from "../ui/popover";
import { ThreadDetailsControl } from "./ThreadDetailsControl";
import {
  THREAD_DETAILS_PANEL_ICON_CLASS,
  THREAD_DETAILS_PANEL_LABEL_CLASS,
} from "./threadDetailsPanelStyles";

/** The project's tracked folders, editable from the thread's Workspace card. */
export function ThreadWorkspaceFoldersControl(props: {
  environmentId: EnvironmentId;
  projectId: ProjectId;
}) {
  const gt = useGT();
  const project = useProject(scopeProjectRef(props.environmentId, props.projectId));
  if (project === null || project.isScratch) return null;
  const count = project.trackedFolders?.length ?? 0;
  return (
    <Popover>
      <PopoverTrigger render={<ThreadDetailsControl />}>
        <FolderPlusIcon className={THREAD_DETAILS_PANEL_ICON_CLASS} />
        <span className={THREAD_DETAILS_PANEL_LABEL_CLASS}>
          {count === 0 ? gt("Add workspace folder") : gt("Workspace folders ({count})", { count })}
        </span>
      </PopoverTrigger>
      <PopoverPopup side="left" align="start" className="w-96">
        <PopoverTitle>
          <T>Workspace folders</T>
        </PopoverTitle>
        <CheckoutRepositories
          member={{ ...project, physicalProjectKey: project.id, environmentLabel: project.title }}
        />
      </PopoverPopup>
    </Popover>
  );
}
