import { FootnoteNode, FootnoteReferenceNode } from './Ast.js';
import { Lexer } from './Lexer.js';
export interface Destination {
    url: string;
    title?: string;
}
export declare function normalizeLabel(label: string): string;
export declare function destination(source: string): Destination | undefined;
interface NoteDefinition {
    line: number;
    last: number;
    prefix: number;
    node?: FootnoteNode;
}
export declare class References {
    private readonly notes;
    readonly used: NoteDefinition[];
    cite(label: string): FootnoteReferenceNode | undefined;
    readonly lines: Set<number>;
    readonly links: Map<string, Destination>;
    collect(lexer: Lexer): void;
}
export {};
