import { MarkdownNode } from './Ast.js';
export declare class Renderer {
    render(node: MarkdownNode): string;
    private renderChildren;
}
