export interface Document {
    kind: 'document';
    children: Part[];
}
export type Part = {
    kind: 'text' | 'code' | 'math' | 'displayMath';
    value: string;
} | {
    kind: 'codeBlock';
    value: string;
    language?: string;
} | {
    kind: 'break';
    hard: boolean;
} | {
    kind: 'rule';
} | {
    kind: 'heading';
    level: number;
    children: Part[];
} | {
    kind: 'paragraph' | 'quote' | 'table' | 'row' | 'strong' | 'emphasis' | 'strike' | 'underline' | 'superscript' | 'subscript';
    children: Part[];
} | {
    kind: 'link';
    url: string;
    children: Part[];
    title?: string;
} | {
    kind: 'image';
    url: string;
    alt: string;
    title?: string;
} | {
    kind: 'list';
    ordered: boolean;
    start: number;
    children: Part[];
} | {
    kind: 'item';
    checked?: boolean;
    children: Part[];
} | {
    kind: 'cell';
    header: boolean;
    children: Part[];
} | {
    kind: 'unsupported';
    name: string;
    children: Part[];
};
export declare const text: (value: string) => Part;
export declare function compact(parts: Part[]): Part[];
export declare function document(parts: Part[]): Document;
