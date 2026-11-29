import type { ReactNode } from "react";
import styles from "./guide.module.css";

function renderInline(source: string, keyPrefix: string): ReactNode[] {
  const pattern = /(\*\*[^*]+\*\*|__[^_]+__|`[^`]+`|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let partIndex = 0;

  while ((match = pattern.exec(source))) {
    if (match.index > lastIndex) nodes.push(source.slice(lastIndex, match.index));
    const token = match[0];
    const key = `${keyPrefix}-${partIndex++}`;
    if (token.startsWith("**") || token.startsWith("__")) {
      nodes.push(<strong key={key}>{token.slice(2, -2)}</strong>);
    } else if (token.startsWith("`")) {
      nodes.push(<code key={key}>{token.slice(1, -1)}</code>);
    } else if (token.startsWith("*")) {
      nodes.push(<em key={key}>{token.slice(1, -1)}</em>);
    } else {
      const link = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (link && /^(https?:|mailto:|tel:)/i.test(link[2])) {
        nodes.push(<a key={key} href={link[2]}>{link[1]}</a>);
      } else {
        nodes.push(token);
      }
    }
    lastIndex = match.index + token.length;
  }
  if (lastIndex < source.length) nodes.push(source.slice(lastIndex));
  return nodes;
}

function tableCells(line: string) {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
}

function isBlockStart(lines: string[], index: number) {
  const line = lines[index].trim();
  return !line || /^#{3,4}\s/.test(line) || /^\|/.test(line) || /^>/.test(line) || /^([-*_])\1\1+$/.test(line)
    || /^\s*[-*+]\s+/.test(lines[index]) || /^\s*\d+\.\s+/.test(lines[index]);
}

export function MarkdownContent({ markdown }: { markdown: string }) {
  const lines = markdown.split(/\r?\n/);
  const nodes: ReactNode[] = [];
  let index = 0;
  let blockIndex = 0;

  while (index < lines.length) {
    const line = lines[index];
    const trimmed = line.trim();
    const key = `block-${blockIndex++}`;
    if (!trimmed) { index += 1; continue; }
    if (/^([-*_])\1\1+$/.test(trimmed)) { nodes.push(<hr key={key} />); index += 1; continue; }

    const heading = trimmed.match(/^(#{3,4})\s+(.+)$/);
    if (heading) {
      const id = heading[2].toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
      nodes.push(heading[1].length === 3
        ? <h2 id={id} key={key}>{renderInline(heading[2], key)}</h2>
        : <h3 id={id} key={key}>{renderInline(heading[2], key)}</h3>);
      index += 1;
      continue;
    }

    if (trimmed.startsWith("|") && index + 1 < lines.length && /^\s*\|?\s*:?-{3,}/.test(lines[index + 1])) {
      const headerCells = tableCells(line);
      index += 2;
      const rows: string[][] = [];
      while (index < lines.length && lines[index].trim().startsWith("|")) rows.push(tableCells(lines[index++]));
      nodes.push(<div className={styles.tableScroller} key={key}><table><thead><tr>{headerCells.map((cell, cellIndex) => <th key={cellIndex}>{renderInline(cell, `${key}-head-${cellIndex}`)}</th>)}</tr></thead><tbody>{rows.map((row, rowIndex) => <tr key={rowIndex}>{headerCells.map((_, cellIndex) => <td key={cellIndex}>{renderInline(row[cellIndex] || "", `${key}-${rowIndex}-${cellIndex}`)}</td>)}</tr>)}</tbody></table></div>);
      continue;
    }

    if (trimmed.startsWith(">")) {
      const quote: string[] = [];
      while (index < lines.length && lines[index].trim().startsWith(">")) quote.push(lines[index++].trim().replace(/^>\s?/, ""));
      nodes.push(<blockquote key={key}><p>{renderInline(quote.join(" "), key)}</p></blockquote>);
      continue;
    }

    const listMatch = line.match(/^\s*([-*+]\s+|\d+\.\s+)/);
    if (listMatch) {
      const ordered = /^\d/.test(listMatch[1]);
      const items: { text: string; indent: number }[] = [];
      while (index < lines.length) {
        const item = lines[index].match(/^(\s*)(?:[-*+]\s+|\d+\.\s+)(.+)$/);
        if (!item) break;
        items.push({ text: item[2].trim(), indent: Math.floor(item[1].length / 2) });
        index += 1;
      }
      const List = ordered ? "ol" : "ul";
      nodes.push(<List key={key} className={styles.list}>{items.map((item, itemIndex) => <li key={itemIndex} style={{ marginInlineStart: item.indent ? `${item.indent * 1.25}rem` : undefined }}>{renderInline(item.text, `${key}-${itemIndex}`)}</li>)}</List>);
      continue;
    }

    const paragraph: string[] = [trimmed];
    index += 1;
    while (index < lines.length && !isBlockStart(lines, index)) paragraph.push(lines[index++].trim());
    nodes.push(<p key={key}>{renderInline(paragraph.join(" "), key)}</p>);
  }

  return <div className={styles.markdownContent}>{nodes}</div>;
}
