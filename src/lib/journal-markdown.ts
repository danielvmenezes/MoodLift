import type { ListNode } from "@lexical/list";
import {
  BOLD_ITALIC_STAR,
  BOLD_STAR,
  CHECK_LIST,
  HEADING,
  ITALIC_STAR,
  ORDERED_LIST,
  STRIKETHROUGH,
  UNORDERED_LIST,
  type TextFormatTransformer,
  type Transformer,
} from "@lexical/markdown";
import { $getWritableNodeState, NODE_STATE_KEY } from "lexical";

/** `++underline++`; Markdown has no underline of its own. */
const UNDERLINE: TextFormatTransformer = { format: ["underline"], tag: "++", type: "text-format" };

/**
 * What the journal editor reads and writes (see journal-format.ts for the
 * syntax). The checklist comes before the plain list so `- [ ]` isn't read as
 * a dash item.
 */
export const JOURNAL_TRANSFORMERS: Transformer[] = [
  HEADING,
  CHECK_LIST,
  UNORDERED_LIST,
  ORDERED_LIST,
  BOLD_ITALIC_STAR,
  BOLD_STAR,
  ITALIC_STAR,
  STRIKETHROUGH,
  UNDERLINE,
];

/**
 * @lexical/markdown keeps a list's marker (`*` or `-`) in node state under this
 * key, so `* item` and `- item` survive a round trip, but it doesn't export the
 * state's config. Dashed lists are `-`, bulleted ones `*`. These read and set
 * that same value through Lexical's public node-state functions.
 */
const MARKER_KEY = "mdListMarker";

export function $getListMarker(list: ListNode): "*" | "-" {
  const state = (list.exportJSON() as { [NODE_STATE_KEY]?: Record<string, unknown> })[NODE_STATE_KEY];
  const marker = state?.[MARKER_KEY];
  return marker === "*" || marker === "+" ? "*" : "-";
}

export function $setListMarker(list: ListNode, marker: "*" | "-") {
  $getWritableNodeState(list).updateFromUnknown(MARKER_KEY, marker);
}
