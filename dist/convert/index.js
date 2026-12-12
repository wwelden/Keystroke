/** @module keystroke/convert */
import { compile } from '../index.js';
import { htmlToLatex, htmlToLatexBodyOnly } from '../html/index.js';
import { latexToHtml } from '../latex/index.js';
/**
 * Convert using the selected direct entry point. Omit options to keep its default template.
 * @throws TypeError for unsupported pairs or incompatible output settings.
 */
export function convert(input, route) {
    const { from, to, bodyOnly } = route;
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
