import type { Document } from './model.js';
/** Math is trusted TeX. All ordinary text is escaped at the output boundary. */
export declare function toLatex(document: Document, bodyOnly?: boolean): string;
