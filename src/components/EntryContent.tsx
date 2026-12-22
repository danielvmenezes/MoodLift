import { Check } from "lucide-react";
import { useMemo, type ReactNode } from "react";
import { parseEntry, type Span } from "@/lib/journal-format";
import f from "./EntryFormat.module.css";

/** A run of text with its formatting, as elements so nothing in it is ever read as HTML. */
function Spans({ spans }: { spans: Span[] }) {
  return spans.map((span, i) => {
    let node: ReactNode = span.text;
    if (span.strike) node = <s className={f.strike}>{node}</s>;
    if (span.underline) node = <u className={f.underline}>{node}</u>;
    if (span.italic) node = <em className={f.italic}>{node}</em>;
    if (span.bold) node = <strong className={f.bold}>{node}</strong>;
    return <span key={i}>{node}</span>;
  });
}

/**
 * A saved entry, formatted. With `onToggle`, its checklist items can be ticked
 * off right here; otherwise they're shown as they are.
 */
export default function EntryContent({
  text,
  className,
  onToggle,
}: {
  text: string;
  className?: string;
  onToggle?: (index: number) => void;
}) {
  const blocks = useMemo(() => parseEntry(text), [text]);
  return (
    <div className={className} data-testid="journal-entry-text">
      {blocks.map((block, i) => {
        switch (block.kind) {
          case "paragraph":
            return (
              <p key={i} className={f.paragraph}>
                <Spans spans={block.spans} />
              </p>
            );
          case "title":
          case "heading":
          case "subheading":
            return (
              <p key={i} className={f[block.kind]} data-style={block.kind}>
                <Spans spans={block.spans} />
              </p>
            );
          case "bullet":
          case "dash":
            return (
              <ul key={i} className={f.list} data-marker={block.kind === "dash" ? "-" : "*"}>
                {block.items.map((spans, j) => (
                  <li key={j}>
                    <Spans spans={spans} />
                  </li>
                ))}
              </ul>
            );
          case "number":
            return (
              <ol key={i} className={f.list} start={block.start}>
                {block.items.map((spans, j) => (
                  <li key={j}>
                    <Spans spans={spans} />
                  </li>
                ))}
              </ol>
            );
          case "check":
            return (
              <ul key={i} className={`${f.list} ${f.checklist}`}>
                {block.items.map((item) => (
                  <li key={item.index}>
                    <label className={f.checkRow} data-checked={item.checked}>
                      <input
                        type="checkbox"
                        className={f.checkInput}
                        checked={item.checked}
                        disabled={!onToggle}
                        onChange={() => onToggle?.(item.index)}
                        data-testid="journal-check"
                      />
                      <span className={f.checkBox} aria-hidden="true">
                        {item.checked && <Check size={13} strokeWidth={3.5} />}
                      </span>
                      <span>
                        <Spans spans={item.spans} />
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
            );
        }
      })}
    </div>
  );
}
