import {
  $insertList,
  $isListNode,
  ListNode,
  REMOVE_LIST_COMMAND,
  type ListType,
} from "@lexical/list";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { $createHeadingNode, $isHeadingNode, type HeadingTagType } from "@lexical/rich-text";
import { $setBlocksType } from "@lexical/selection";
import { $getNearestNodeOfType } from "@lexical/utils";
import {
  $createParagraphNode,
  $getSelection,
  $isRangeSelection,
  FORMAT_TEXT_COMMAND,
  type TextFormatType,
} from "lexical";
import { ALargeSmall, Bold, Italic, ListChecks, Strikethrough, Underline, type LucideIcon } from "lucide-react";
import { useEffect, useId, useState, type MouseEvent } from "react";
import { $getListMarker, $setListMarker } from "@/lib/journal-markdown";
import styles from "./FormatBar.module.css";

type Style = "title" | "heading" | "subheading" | "body";
type List = "bullet" | "dash" | "number" | "check";
type Active = { style: Style; list: List | null; formats: Set<TextFormatType> };

const STYLES: { id: Style; label: string; tag?: HeadingTagType }[] = [
  { id: "title", label: "Title", tag: "h1" },
  { id: "heading", label: "Heading", tag: "h2" },
  { id: "subheading", label: "Subheading", tag: "h3" },
  { id: "body", label: "Body" },
];
const FORMATS: { id: TextFormatType; label: string; icon: LucideIcon }[] = [
  { id: "bold", label: "Bold", icon: Bold },
  { id: "italic", label: "Italic", icon: Italic },
  { id: "underline", label: "Underline", icon: Underline },
  { id: "strikethrough", label: "Strikethrough", icon: Strikethrough },
];
const LISTS: { id: Exclude<List, "check">; label: string; mark: string }[] = [
  { id: "bullet", label: "Bulleted list", mark: "•" },
  { id: "dash", label: "Dashed list", mark: "–" },
  { id: "number", label: "Numbered list", mark: "1." },
];
const HEADING_STYLES: Record<string, Style> = { h1: "title", h2: "heading", h3: "subheading" };
const NOTHING: Active = { style: "body", list: null, formats: new Set() };

/** Keeps the editor's selection (and the keyboard) while a button is pressed. */
const keepFocus = (event: MouseEvent) => event.preventDefault();

/**
 * The journal's formatting controls, like Apple Notes: Aa opens text styles,
 * bold/italic/underline/strikethrough and lists; checklists have a button of
 * their own. Each reflects the text the cursor is in.
 */
export default function FormatBar() {
  const [editor] = useLexicalComposerContext();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<Active>(NOTHING);
  const panelId = useId();

  useEffect(
    () =>
      editor.registerUpdateListener(({ editorState }) =>
        editorState.read(() => {
          const selection = $getSelection();
          if (!$isRangeSelection(selection)) return;
          const node = selection.anchor.getNode();
          const block = node.getKey() === "root" ? null : node.getTopLevelElement();
          const list = $getNearestNodeOfType(node, ListNode);
          let kind: List | null = null;
          if (list) {
            const type = list.getListType();
            kind = type === "bullet" ? ($getListMarker(list) === "-" ? "dash" : "bullet") : type;
          }
          setActive({
            style: $isHeadingNode(block) ? (HEADING_STYLES[block.getTag()] ?? "subheading") : "body",
            list: kind,
            formats: new Set(FORMATS.map((f) => f.id).filter((f) => selection.hasFormat(f))),
          });
        }),
      ),
    [editor],
  );

  const setStyle = (style: Style) => {
    if (active.list) editor.dispatchCommand(REMOVE_LIST_COMMAND, undefined);
    editor.update(() => {
      const selection = $getSelection();
      if (!$isRangeSelection(selection)) return;
      const tag = STYLES.find((s) => s.id === style)?.tag;
      $setBlocksType(selection, () => (tag ? $createHeadingNode(tag) : $createParagraphNode()));
    });
  };

  const setList = (kind: List) => {
    if (active.list === kind) return editor.dispatchCommand(REMOVE_LIST_COMMAND, undefined);
    editor.update(() => {
      const type: ListType = kind === "dash" ? "bullet" : kind;
      $insertList(type);
      const selection = $getSelection();
      if (!$isRangeSelection(selection)) return;
      const list = $getNearestNodeOfType(selection.anchor.getNode(), ListNode);
      // Markdown keeps the marker: `*` for bullets, `-` for dashes and checklists.
      if ($isListNode(list)) $setListMarker(list, kind === "bullet" ? "*" : "-");
    });
  };

  return (
    <div className={styles.bar}>
      <div className={styles.row} role="toolbar" aria-label="Formatting">
        <button
          type="button"
          className={styles.button}
          aria-label="Text style"
          aria-expanded={open}
          aria-controls={panelId}
          data-testid="format-toggle"
          onMouseDown={keepFocus}
          onClick={() => setOpen(!open)}
        >
          <ALargeSmall size={20} strokeWidth={2} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={styles.button}
          aria-label="Checklist"
          aria-pressed={active.list === "check"}
          onMouseDown={keepFocus}
          onClick={() => setList("check")}
        >
          <ListChecks size={20} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>

      {open && (
        <div id={panelId} className={styles.panel} data-testid="format-panel">
          <div className={styles.styles} role="group" aria-label="Text style">
            {STYLES.map((s) => (
              <button
                key={s.id}
                type="button"
                className={styles.style}
                data-style={s.id}
                aria-pressed={active.style === s.id && !active.list}
                onMouseDown={keepFocus}
                onClick={() => setStyle(s.id)}
              >
                {s.label}
              </button>
            ))}
          </div>
          <div className={styles.split}>
            <div className={styles.group} role="group" aria-label="Text formatting">
              {FORMATS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  className={styles.button}
                  aria-label={label}
                  aria-pressed={active.formats.has(id)}
                  onMouseDown={keepFocus}
                  onClick={() => editor.dispatchCommand(FORMAT_TEXT_COMMAND, id)}
                >
                  <Icon size={18} strokeWidth={2.25} aria-hidden="true" />
                </button>
              ))}
            </div>
            <div className={styles.group} role="group" aria-label="Lists">
              {LISTS.map(({ id, label, mark }) => (
                <button
                  key={id}
                  type="button"
                  className={styles.button}
                  aria-label={label}
                  aria-pressed={active.list === id}
                  onMouseDown={keepFocus}
                  onClick={() => setList(id)}
                >
                  <span className={styles.mark} aria-hidden="true">
                    {mark}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
