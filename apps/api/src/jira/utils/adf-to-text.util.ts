// M17 — Atlassian Document Format (ADF) → plain-text flattener.
//
// Walks the ADF tree and emits a readable plain-text approximation. We do
// NOT pull in Atlassian's first-party libraries (@atlaskit/adf-utils is
// ~550kB, tree-shake-unfriendly) because the issue-description node set
// we encounter is small.
//
// Per [research.md R6](../../../../specs/017-jira-integration/research.md):
//   - paragraphs → text + "\n\n"
//   - heading    → text + "\n\n" (level dropped — plain text)
//   - text       → node.text; with link mark, append " (href)"
//   - hardBreak  → "\n"
//   - bulletList / orderedList / listItem → "- " or "1. " per item
//   - codeBlock  → triple-backtick fence
//   - unknown    → recurse into content if present, else skip
//
// Final pass collapses 3+ newlines to 2 and trims outer whitespace.

interface AdfMark {
  type: string;
  attrs?: { href?: string };
}

interface AdfNode {
  type?: string;
  text?: string;
  marks?: AdfMark[];
  attrs?: Record<string, unknown>;
  content?: AdfNode[];
}

const renderTextNode = (node: AdfNode): string => {
  const text = node.text ?? '';
  const link = node.marks?.find((m) => m.type === 'link');
  if (link?.attrs?.href) {
    return `${text} (${link.attrs.href})`;
  }
  return text;
};

const renderListItem = (node: AdfNode, prefix: string): string => {
  const inner = (node.content ?? [])
    .map((child) => renderNode(child))
    .join('')
    .trim();
  return `${prefix}${inner}\n`;
};

const renderNode = (node: AdfNode): string => {
  if (!node || typeof node !== 'object') return '';

  switch (node.type) {
    case undefined:
      return '';
    case 'doc':
      return (node.content ?? [])
        .map((child) => renderNode(child))
        .join('')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    case 'paragraph':
      return (node.content ?? []).map((child) => renderNode(child)).join('') + '\n\n';
    case 'heading':
      return (node.content ?? []).map((child) => renderNode(child)).join('') + '\n\n';
    case 'text':
      return renderTextNode(node);
    case 'hardBreak':
      return '\n';
    case 'bulletList':
      return (
        (node.content ?? [])
          .map((child) =>
            child.type === 'listItem' ? renderListItem(child, '- ') : renderNode(child),
          )
          .join('') + '\n'
      );
    case 'orderedList': {
      let counter = 1;
      return (
        (node.content ?? [])
          .map((child) =>
            child.type === 'listItem'
              ? renderListItem(child, `${counter++}. `)
              : renderNode(child),
          )
          .join('') + '\n'
      );
    }
    case 'codeBlock':
      return '```\n' + (node.content ?? []).map((child) => renderNode(child)).join('') + '\n```\n\n';
    default:
      return (node.content ?? []).map((child) => renderNode(child)).join('');
  }
};

/**
 * Flatten an ADF document to plain text. Returns `null` when the input is
 * null/undefined or has no content nodes.
 */
export const adfToText = (input: unknown): string | null => {
  if (!input || typeof input !== 'object') return null;
  const node = input as AdfNode;
  if (node.type !== 'doc') {
    // Try to render anyway (defensive — some ADF servers return root paragraphs).
    const text = renderNode(node).replace(/\n{3,}/g, '\n\n').trim();
    return text === '' ? null : text;
  }
  if (!Array.isArray(node.content) || node.content.length === 0) {
    return null;
  }
  const text = renderNode(node);
  return text === '' ? null : text;
};
