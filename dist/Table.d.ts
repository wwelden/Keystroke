import type { TableAlignment } from './Ast.js';
export interface CellSource {
    text: string;
    offset: number;
}
export declare function splitRow(line: string): CellSource[] | undefined;
export declare function alignments(line: string, width: number): TableAlignment[] | undefined;
