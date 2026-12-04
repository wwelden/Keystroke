import type { Node } from "./Ast.js";
/**
 * Renders content that starts a paragraph: each node in order, followed by
 * `separator`. A <br> with no line to end is dropped, because LaTeX stops with
 * "There's no line here to end" at a \\ that starts a paragraph: at the start
 * of the content, after a block element, or after a blank line. A <br> later
 * on a line renders as usual.
 */
export declare function renderFlow(nodes: Node[], separator?: string, render?: (node: Node) => string): string;
