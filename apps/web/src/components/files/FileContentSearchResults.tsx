import type { ProjectContentMatch } from "@t3tools/contracts";
import { T, useGT } from "gt-react";

import { Spinner } from "~/components/ui/spinner";
import { useRenderedAppearance, useTheme } from "~/hooks/useTheme";

import { PierreEntryIcon } from "../chat/PierreEntryIcon";
import { HighlightedSearchLine } from "../search/HighlightedSearchLine";
import { groupMatches, splitPath } from "../search/ProjectContentSearchDialog";
import { ScrollArea } from "../ui/scroll-area";

// ponytail: syntax-highlighting every row stalls the UI; past this, ask the user to refine.
const VISIBLE_MATCH_LIMIT = 200;

export function FileContentSearchResults(props: {
  readonly matches: ReadonlyArray<ProjectContentMatch>;
  readonly isPending: boolean;
  readonly error: string | null;
  readonly invalidRegex: boolean;
  readonly truncated: boolean;
  readonly onOpenMatch: (match: ProjectContentMatch) => void;
}) {
  const gt = useGT();
  const { resolvedTheme } = useTheme();
  const renderedAppearance = useRenderedAppearance();
  const { matches } = props;
  const groups = groupMatches(matches.slice(0, VISIBLE_MATCH_LIMIT));
  const fileCount = new Set(matches.map((match) => match.path)).size;
  const more = props.truncated || matches.length > VISIBLE_MATCH_LIMIT;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div role="status" className="shrink-0 px-3 py-1 text-xs text-muted-foreground">
        {props.isPending ? (
          <span className="flex items-center gap-2">
            <Spinner size="sm" /> <T>Searching…</T>
          </span>
        ) : props.error ? (
          <span className="text-destructive">{props.error}</span>
        ) : props.invalidRegex ? (
          <span className="text-destructive">
            <T>Invalid regular expression</T>
          </span>
        ) : matches.length === 0 ? (
          gt("No results found.")
        ) : more ? (
          gt("{results}+ results in {files} files", {
            results: matches.length.toLocaleString(),
            files: fileCount.toLocaleString(),
          })
        ) : (
          gt("{results} results in {files} files", {
            results: matches.length.toLocaleString(),
            files: fileCount.toLocaleString(),
          })
        )}
      </div>
      {matches.length > 0 ? (
        <ScrollArea className="min-h-0 flex-1" scrollFade>
          <div className="pb-2">
            {groups.map((group) => {
              const path = splitPath(group.path);
              return (
                <section key={group.path}>
                  <div className="sticky top-0 z-10 flex h-7 items-center gap-1.5 bg-background/95 px-2 text-xs backdrop-blur-sm">
                    <PierreEntryIcon
                      pathValue={group.path}
                      kind="file"
                      theme={resolvedTheme}
                      className="size-3.5 shrink-0"
                    />
                    <span className="shrink-0 font-medium text-foreground">{path.name}</span>
                    {path.directory ? (
                      <span className="min-w-0 truncate text-muted-foreground">
                        {path.directory}
                      </span>
                    ) : null}
                    <span className="ml-auto shrink-0 rounded-full bg-muted px-1.5 tabular-nums text-3xs text-muted-foreground">
                      {group.matches.length}
                    </span>
                  </div>
                  {group.matches.map((match) => (
                    <button
                      type="button"
                      key={`${match.path}:${match.lineNumber}:${match.resultIndex}`}
                      className="flex h-6 w-full min-w-0 items-center gap-2 ps-6 pe-2 text-left font-mono text-xs hover:bg-accent/60"
                      onClick={() => props.onOpenMatch(match)}
                    >
                      <span className="w-8 shrink-0 text-right tabular-nums text-muted-foreground/70">
                        {match.lineNumber}
                      </span>
                      <span className="min-w-0 flex-1 truncate whitespace-pre">
                        <HighlightedSearchLine
                          match={match}
                          path={group.path}
                          theme={renderedAppearance}
                        />
                      </span>
                    </button>
                  ))}
                </section>
              );
            })}
            {more ? (
              <div className="px-3 py-2 text-xs text-muted-foreground">
                <T>More matches available. Refine your search.</T>
              </div>
            ) : null}
          </div>
        </ScrollArea>
      ) : null}
    </div>
  );
}
