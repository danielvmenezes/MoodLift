import { HistoryExtension } from "@lexical/history";
import {
  $isListNode,
  CheckListExtension,
  ListExtension,
  ListNode,
} from "@lexical/list";
import {
  $convertFromMarkdownString,
  $convertToMarkdownString,
} from "@lexical/markdown";
import { AutoFocusPlugin } from "@lexical/react/LexicalAutoFocusPlugin";
import { useLexicalComposerContext } from "@lexical/react/LexicalComposerContext";
import { ContentEditable } from "@lexical/react/LexicalContentEditable";
import { LexicalExtensionComposer } from "@lexical/react/LexicalExtensionComposer";
import { MarkdownShortcutPlugin } from "@lexical/react/LexicalMarkdownShortcutPlugin";
import { RichTextExtension } from "@lexical/rich-text";
import { $trimTextContentFromAnchor } from "@lexical/selection";
import { $restoreEditorState } from "@lexical/utils";
import {
  $getNodeByKey,
  $getSelection,
  $isRangeSelection,
  defineExtension,
  RootNode,
  type EditorThemeClasses,
} from "lexical";
import { useEffect, useRef, useState } from "react";
import { JOURNAL_CHAR_LIMIT, JOURNAL_STORED_LIMIT } from "@/lib/journal";
import { visibleText } from "@/lib/journal-format";
import { $getListMarker, JOURNAL_TRANSFORMERS } from "@/lib/journal-markdown";
import f from "./EntryFormat.module.css";
import FormatBar from "./FormatBar";

const THEME: EditorThemeClasses = {
  paragraph: f.paragraph,
  heading: {
    h1: f.title,
    h2: f.heading,
    h3: f.subheading,
    h4: f.subheading,
    h5: f.subheading,
    h6: f.subheading,
  },
  list: {
    ul: f.list,
    ol: f.list,
    checklist: f.checklist,
    listitemChecked: `${f.checkItem} ${f.checked}`,
    listitemUnchecked: f.checkItem,
  },
  text: {
    bold: f.bold,
    italic: f.italic,
    underline: f.underline,
    strikethrough: f.strike,
    underlineStrikethrough: f.underlineStrike,
  },
};

const toMarkdown = () =>
  $convertToMarkdownString(JOURNAL_TRANSFORMERS, undefined, true);

/** How far the entry is over its limits: shown characters, or stored ones. */
function $overLimit() {
  const markdown = toMarkdown();
  return Math.max(
    visibleText(markdown).length - JOURNAL_CHAR_LIMIT,
    markdown.length - JOURNAL_STORED_LIMIT,
  );
}

/**
 * Stops the entry at its limit, before anything past it is drawn: typing stops
 * exactly at it, and a paste keeps what fits (Lexical's own max-length approach).
 */
function LimitPlugin() {
  const [editor] = useLexicalComposerContext();
  useEffect(
    () =>
      editor.registerNodeTransform(RootNode, () => {
        const over = $overLimit();
        if (over <= 0) return;
        const selection = $getSelection();
        // Runs again after trimming, until the entry fits.
        if ($isRangeSelection(selection) && selection.isCollapsed())
          $trimTextContentFromAnchor(editor, selection.anchor, over);
        else $restoreEditorState(editor, editor.getEditorState());
      }),
    [editor],
  );
  return null;
}

/** Reports each change to the text as Markdown. */
function ChangePlugin({
  initial,
  onChange,
}: {
  initial: string;
  onChange: (markdown: string) => void;
}) {
  const [editor] = useLexicalComposerContext();
  const report = useRef(onChange);
  useEffect(() => {
    report.current = onChange;
  });
  useEffect(() => {
    let last = initial;
    return editor.registerUpdateListener(
      ({ editorState, dirtyElements, dirtyLeaves }) => {
        if (dirtyElements.size === 0 && dirtyLeaves.size === 0) return; // the cursor moved
        const markdown = editorState.read(toMarkdown);
        if (markdown === last) return;
        last = markdown;
        report.current(markdown);
      },
    );
  }, [editor, initial]);
  return null;
}

/** Puts each unordered list's marker on its element, so CSS draws dashes or bullets. */
function ListMarkerPlugin() {
  const [editor] = useLexicalComposerContext();
  useEffect(
    () =>
      editor.registerMutationListener(
        ListNode,
        (mutations) =>
          editor.getEditorState().read(() => {
            for (const [key, mutation] of mutations) {
              if (mutation === "destroyed") continue;
              const node = $getNodeByKey(key);
              const element = editor.getElementByKey(key);
              if ($isListNode(node) && element)
                element.dataset.marker = $getListMarker(node);
            }
          }),
        { skipInitialization: false },
      ),
    [editor],
  );
  return null;
}

/**
 * The journal's text editor: formatting shows as you type, and the entry goes
 * in and out as Markdown (see journal-format.ts). Loaded only when someone
 * starts writing, so the editor stays out of the quote page's first load.
 */
export default function RichEntryEditor({
  value,
  onChange,
  id,
  labelledBy,
  describedBy,
  autoFocus,
  className,
}: {
  value: string;
  onChange: (markdown: string) => void;
  id: string;
  labelledBy: string;
  describedBy: string;
  autoFocus?: boolean;
  className?: string;
}) {
  // Only the first value: after that the editor holds the text and reports changes.
  const [initial] = useState(value);
  // Built once: a new extension would make a new editor.
  const [extension] = useState(() =>
    defineExtension({
      name: "journal",
      namespace: "journal",
      theme: THEME,
      dependencies: [
        RichTextExtension,
        HistoryExtension,
        ListExtension,
        CheckListExtension,
      ],
      $initialEditorState: () =>
        $convertFromMarkdownString(
          initial,
          JOURNAL_TRANSFORMERS,
          undefined,
          true,
        ),
    }),
  );

  return (
    <LexicalExtensionComposer extension={extension} contentEditable={null}>
      <FormatBar />
      {/* A block, not flex, parent: Chrome can focus an editable in a flex box on a click beside it. */}
      <div>
        <ContentEditable
          id={id}
          className={className}
          ariaLabelledBy={labelledBy}
          ariaDescribedBy={describedBy}
          ariaMultiline
          autoCapitalize="sentences"
          data-testid="journal-text"
        />
      </div>
      <MarkdownShortcutPlugin transformers={JOURNAL_TRANSFORMERS} />
      <ListMarkerPlugin />
      <LimitPlugin />
      <ChangePlugin initial={initial} onChange={onChange} />
      {autoFocus && <AutoFocusPlugin defaultSelection="rootEnd" />}
    </LexicalExtensionComposer>
  );
}
