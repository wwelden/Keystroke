/** @module keystroke/convert */
import { fromLatex } from './latex.js';
import { fromHtml } from './html.js';
import { toMarkdown } from './toMarkdown.js';
import { fromMarkdown } from './markdown.js';
import { toLatex } from './toLatex.js';
import { compile, parse } from '../index.js';
import { Lexer as HtmlLexer, Parser as HtmlParser, htmlToLatex, htmlToLatexBodyOnly } from '../html/index.js';
import { Lexer as LatexLexer, Parser as LatexParser, latexToHtml } from '../latex/index.js';
/**
 * Convert between supported formats. Markdown to LaTeX preserves trusted TeX math.
 * @throws TypeError for unsupported pairs or incompatible output settings.
 */
export function convert(input, route) {
    const { from, to, bodyOnly } = route;
    if (route.from === 'latex' && route.to === 'markdown') {
        const parser = new LatexParser(new LatexLexer(input, 'markdown'));
        return toMarkdown(fromLatex(parser.parseDocument(), 'markdown'));
    }
    if (route.from === 'html' && route.to === 'markdown') {
        const parser = new HtmlParser(new HtmlLexer(input), 'markdown');
        return toMarkdown(fromHtml(parser.parseDocument()));
    }
    if (route.from === 'markdown' && route.to === 'latex') {
        return toLatex(fromMarkdown(parse(input, { frontMatter: route.options?.frontMatter })), bodyOnly);
    }
    if (route.from === 'markdown' && route.to === 'html') {
        if (bodyOnly === false)
            throw new TypeError('Markdown produces an HTML fragment only');
        return compile(input, route.options);
    }
    if (route.from === 'html' && route.to === 'latex') {
        if (route.bodyOnly) {
            if (route.options !== undefined)
                throw new TypeError('Body-only LaTeX has no preamble options');
            return htmlToLatexBodyOnly(input);
        }
        return htmlToLatex(input, route.options);
    }
    if (route.from === 'latex' && route.to === 'html') {
        if (route.options && 'bodyOnly' in route.options)
            throw new TypeError('Set bodyOnly on the route');
        if (route.bodyOnly) {
            if (Object.keys(route.options ?? {}).some(key => key !== 'mathDelimiters')) {
                throw new TypeError('Body-only HTML accepts only mathDelimiters');
            }
            return latexToHtml(input, { ...route.options, bodyOnly: true });
        }
        return latexToHtml(input, route.options);
    }
    throw new TypeError(`Unsupported conversion: ${from} to ${to}`);
}
