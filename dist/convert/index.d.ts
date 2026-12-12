import { type ParseOptions, type CompileOptions } from '../index.js';
import { type RenderOptions as LatexOptions } from '../html/index.js';
import { type RenderOptions as HtmlOptions } from '../latex/index.js';
/** Supported routes. Markdown to HTML produces a fragment. Converter defaults produce full documents. */
export type ConvertOptions = {
    from: 'markdown';
    to: 'latex';
    bodyOnly?: boolean;
    options?: Pick<ParseOptions, 'frontMatter'>;
} | {
    from: 'markdown';
    to: 'html';
    bodyOnly?: true;
    options?: CompileOptions;
} | {
    from: 'html';
    to: 'latex';
    bodyOnly?: false;
    options?: LatexOptions;
} | {
    from: 'html';
    to: 'latex';
    bodyOnly: true;
    options?: never;
} | {
    from: 'latex';
    to: 'html';
    bodyOnly?: false;
    options?: Omit<HtmlOptions, 'bodyOnly'>;
} | {
    from: 'latex';
    to: 'html';
    bodyOnly: true;
    options?: Pick<HtmlOptions, 'mathDelimiters'>;
};
/**
 * Convert between supported formats. Markdown to LaTeX preserves trusted TeX math.
 * @throws TypeError for unsupported pairs or incompatible output settings.
 */
export declare function convert(input: string, route: ConvertOptions): string;
