import { Lexer } from './Lexer.js';
export interface Destination {
    url: string;
    title?: string;
}
export declare function normalizeLabel(label: string): string;
export declare function destination(source: string): Destination | undefined;
export declare class References {
    readonly lines: Set<number>;
    readonly links: Map<string, Destination>;
    collect(lexer: Lexer): void;
}
