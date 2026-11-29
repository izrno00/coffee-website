"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { parseMarkdown, type Block, type Inline } from "./markdown-parse";

type MarkdownProps = {
  text: string;
  /** Still streaming: an unclosed `**` styles to the end instead of flashing. */
  streaming?: boolean;
  /** Called with the href when an internal link is clicked (the phone chat minimizes for most pages). */
  onInternalLink?: (href: string) => void;
};

const linkClass = "font-medium underline underline-offset-2 hover:text-bot-accent";

function renderInline(nodes: Inline[], props: MarkdownProps, key = ""): ReactNode[] {
  return nodes.map((node, index) => {
    const k = `${key}${index}`;
    switch (node.type) {
      case "text":
        return node.text;
      case "br":
        return <br key={k} />;
      case "strong":
        return <strong key={k}>{renderInline(node.children, props, `${k}.`)}</strong>;
      case "em":
        return <em key={k}>{renderInline(node.children, props, `${k}.`)}</em>;
      case "link":
        return node.external ? (
          <a key={k} href={node.href} target="_blank" rel="noopener noreferrer" className={linkClass}>
            {renderInline(node.children, props, `${k}.`)}
          </a>
        ) : (
          // A plain next/link (not HashLink), so /shop/<slug> opens the product modal over the page.
          <Link
            key={k}
            href={node.href}
            scroll={false}
            onClick={() => props.onInternalLink?.(node.href)}
            className={linkClass}
          >
            {renderInline(node.children, props, `${k}.`)}
          </Link>
        );
    }
  });
}

function renderBlock(block: Block, index: number, props: MarkdownProps) {
  switch (block.type) {
    case "p":
      return <p key={index}>{renderInline(block.children, props)}</p>;
    case "ul":
      return (
        <ul key={index} className="list-disc space-y-1 pl-5">
          {block.items.map((item, i) => (
            <li key={i}>{renderInline(item, props)}</li>
          ))}
        </ul>
      );
    case "ol":
      return (
        <ol key={index} start={block.start} className="list-decimal space-y-1 pl-5">
          {block.items.map((item, i) => (
            <li key={i}>{renderInline(item, props)}</li>
          ))}
        </ol>
      );
  }
}

/** Mila's Markdown as React nodes: never raw HTML (UI-rules A10). */
export function Markdown(props: MarkdownProps) {
  const blocks = parseMarkdown(props.text, { streaming: props.streaming });
  return <div className="space-y-2">{blocks.map((block, i) => renderBlock(block, i, props))}</div>;
}
