/**
 * The links in a Markdown answer, kept only where they lead somewhere.
 *
 * The drawer renders the model's answer as Markdown, and a link to an archive path there is a way
 * into the app. The model writes those paths from what its commands printed — but it can also
 * write one it made up, and a link that opens nothing, or someone else's private node, is worse
 * than none. So a path link survives only when the node exists and the asker can see it; any
 * other becomes its own words. Each one kept comes back with its node's type, which the chat opens
 * it by. Web links are left for the drawer, which opens them in a new tab.
 *
 * The answer is parsed with the same Markdown parser the drawer's renderer is built on, so a link
 * here is exactly a link there — inline, by reference, inside a table or a list — and only the
 * link's own source is rewritten; the rest of the answer is kept byte for byte.
 *
 * A path is written as its command printed it, and one with a space or a lone parenthesis in it
 * (`/archive/documents/2025/Kowhai Energy/scan (2 of 3).pdf`) is no link in Markdown. One that names
 * a node is put in angle brackets, where Markdown takes it.
 */

import { fromMarkdown } from 'mdast-util-from-markdown';

type MdNode = {
  type: string;
  url?: string;
  identifier?: string;
  children?: MdNode[];
  position?: { start: { offset?: number }; end: { offset?: number } };
};

/** How many distinct paths one answer may have checked; past that, a link is its words. */
const MAX_CHECKED = 50;

const walk = (node: MdNode, visit: (node: MdNode) => void) => {
  visit(node);
  for (const child of node.children ?? []) walk(child, visit);
};

const decoded = (url: string): string => {
  try {
    return decodeURI(url);
  } catch {
    return url;
  }
};

/** A link's path as a command printed it, and what follows it on its line. */
const BARE_PATH = /\]\((?=(\/[^\n<>]*))/g;
/** How many of the parentheses after a path are tried as its link's end. */
const MAX_ENDS = 4;

/**
 * `text` with each link path that has a space or a parenthesis in it put in angle brackets, when it
 * is a node's (`isNode`): the path ends at the first `)` that makes it one.
 */
const bracketed = async (text: string, isNode: (path: string) => Promise<boolean>): Promise<string> => {
  let out = '';
  let at = 0;
  for (const match of text.matchAll(BARE_PATH)) {
    const start = match.index + 2;
    const rest = match[1].split('](')[0];
    let end = rest.indexOf(')');
    for (let tried = 0; end >= 0 && tried < MAX_ENDS && !(await isNode(rest.slice(0, end))); tried++) end = rest.indexOf(')', end + 1);
    const path = end < 0 ? '' : rest.slice(0, end);
    if (!/[\s()]/.test(path) || !(await isNode(path))) continue;
    out += `${text.slice(at, start)}<${path}>`;
    at = start + end;
  }
  return out + text.slice(at);
};

export const keepKnownLinks = async (
  answer: string,
  typeOf: (path: string) => Promise<string | undefined>,
): Promise<{ text: string; types: Record<string, string> }> => {
  const types: Record<string, string> = {};
  if (!answer.includes('](') && !answer.includes(']:')) return { text: answer, types };
  const verdicts = new Map<string, string | undefined>();
  const known = async (url: string): Promise<boolean> => {
    if (!url.startsWith('/')) return true;
    const path = decoded(url).split(/[?#]/)[0];
    if (!verdicts.has(path)) verdicts.set(path, verdicts.size < MAX_CHECKED ? await typeOf(path) : undefined);
    const type = verdicts.get(path);
    if (type !== undefined) types[path.replace(/\/+$/, '')] = type;
    return type !== undefined;
  };

  const text = await bracketed(answer, known);
  const tree = fromMarkdown(text) as MdNode;
  const definitions = new Map<string, MdNode>();
  walk(tree, (node) => {
    if (node.type === 'definition' && node.identifier) definitions.set(node.identifier, node);
  });

  // Source ranges to replace, and what with: a link by its words, a dead definition by nothing.
  const edits: { start: number; end: number; with: string }[] = [];
  const linkNodes: MdNode[] = [];
  walk(tree, (node) => {
    if (node.type === 'link' || node.type === 'linkReference' || node.type === 'definition') linkNodes.push(node);
  });
  for (const node of linkNodes) {
    const url = node.type === 'linkReference' ? definitions.get(node.identifier ?? '')?.url : node.url;
    if (url === undefined || await known(url)) continue;
    const start = node.position?.start.offset;
    const end = node.position?.end.offset;
    if (start === undefined || end === undefined) continue;
    const children = node.children ?? [];
    const first = children[0]?.position?.start.offset;
    const last = children[children.length - 1]?.position?.end.offset;
    const words = first !== undefined && last !== undefined ? text.slice(first, last) : '';
    edits.push({ start, end, with: node.type === 'definition' ? '' : words });
  }
  let out = text;
  for (const edit of edits.sort((a, b) => b.start - a.start)) out = out.slice(0, edit.start) + edit.with + out.slice(edit.end);
  return { text: out, types };
};
