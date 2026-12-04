import type { Node } from "./Ast.js";
import { TokenType } from "./Token.js";

// Elements LaTeX sets as blocks: after one, the next thing starts a paragraph
const BLOCK_TYPES: ReadonlySet<unknown> = new Set([
    TokenType.H1,
    TokenType.H2,
    TokenType.H3,
    TokenType.H4,
    TokenType.H5,
    TokenType.H6,
    TokenType.UL,
    TokenType.OL,
    TokenType.PRE,
    TokenType.BLOCKQUOTE,
    TokenType.HR,
]);

/**
 * Renders content that starts a paragraph: each node in order, followed by
 * `separator`. A <br> with no line to end is dropped, because LaTeX stops with
 * "There's no line here to end" at a \\ that starts a paragraph: at the start
 * of the content, after a block element, or after a blank line. A <br> later
 * on a line renders as usual.
 *
 * `render` is told whether a node that opens with a newline, as a paragraph
 * does, would still be on an open line. `lineOpen` is that answer for content
 * that is itself such a node's.
 */
export function renderFlow(
    nodes: Node[],
    separator: string = "",
    render: (node: Node, lineOpen: boolean) => string = node => node.renderLaTeX(),
    lineOpen: boolean = false,
): string {
    let result = "";

    for (const node of nodes) {
        // Renderer.render accepts a missing node, so one may be among these
        const type = node != null && "type" in node ? node.type : undefined;
        if (type === TokenType.BR && !lineOpen) {
            continue;
        }

        const latex = render(node, lineOpen && !endsWithNewlines(result, 1)) + separator;
        result += latex;

        if (BLOCK_TYPES.has(type) || endsWithNewlines(result, 2)) {
            lineOpen = false;
        } else if (/[^ \t\n]/.test(latex)) {
            // Anything LaTeX typesets starts a line; spaces and newlines alone do not
            lineOpen = true;
        }
    }

    return result;
}

// Whether `latex` ends with `count` newlines, ignoring spaces around them: two make a blank line
function endsWithNewlines(latex: string, count: number): boolean {
    let newlines = 0;
    for (let i = latex.length - 1; i >= 0; i--) {
        if (latex[i] === "\n") {
            newlines++;
            if (newlines === count) {
                return true;
            }
        } else if (latex[i] !== " " && latex[i] !== "\t") {
            return false;
        }
    }
    return false;
}
