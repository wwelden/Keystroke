import { Renderer, RenderOptions, getDefaultCSS } from '../../src/latex/Renderer';
import {
    DocumentNode,
    SectionNode,
    TextNode,
    CommandNode,
    EnvironmentNode,
    ItemNode,
    MathNode,
    htmlEscape,
} from '../../src/latex/Ast';
import { TokenType } from '../../src/latex/Token';
import { academicOptions } from '../../src/latex';

function contentDoc(): DocumentNode {
    return new DocumentNode([new TextNode('Content')]);
}

describe('latex Renderer', () => {
    let r: Renderer;
    beforeEach(() => {
        r = new Renderer();
    });

    it('constructs', () => {
        expect(r).toBeDefined();
    });

    it('renders a TextNode', () => {
        expect(r.render(new TextNode('Hello World'))).toBe('Hello World');
    });

    it.each([
        [1, '<h1>Test</h1>'],
        [2, '<h2>Test</h2>'],
        [3, '<h3>Test</h3>'],
        [4, '<h4>Test</h4>'],
        [5, '<h5>Test</h5>'],
        [6, '<h6>Test</h6>'],
    ])('renders SectionNode level %i', (level, expected) => {
        expect(r.render(new SectionNode(level, 'Test'))).toContain(expected);
    });

    it.each([
        [TokenType.TEXTBF, 'bold', '<strong>bold</strong>'],
        [TokenType.TEXTIT, 'italic', '<em>italic</em>'],
        [TokenType.UNDERLINE, 'underlined', '<u>underlined</u>'],
        [TokenType.SOUT, 'strikethrough', '<s>strikethrough</s>'],
        [TokenType.TEXTSUPERSCRIPT, 'super', '<sup>super</sup>'],
        [TokenType.TEXTSUBSCRIPT, 'sub', '<sub>sub</sub>'],
        [TokenType.TEXTTT, 'code', '<code>code</code>'],
    ])('renders CommandNode %s', (type, value, expected) => {
        expect(r.render(new CommandNode(type, '', value, ''))).toBe(expected);
    });

    it.each([
        [TokenType.ITEMIZE, 'itemize', '<ul>'],
        [TokenType.ENUMERATE, 'enumerate', '<ol>'],
        [TokenType.QUOTE, 'quote', '<blockquote>'],
        [TokenType.TABULAR, 'tabular', '<table>'],
    ])('renders EnvironmentNode %s', (type, environment, expected) => {
        expect(r.render(new EnvironmentNode(type, environment, ''))).toContain(expected);
    });

    it('renders MathNode', () => {
        expect(r.render(new MathNode('E = mc^2', false))).toContain('math-inline');
        expect(r.render(new MathNode('\\sum_{i=1}^{n} i', true))).toContain('math-display');
    });

    it('renders null/undefined node as empty string', () => {
        expect(r.render(null)).toBe('');
        expect(r.render(undefined)).toBe('');
    });

    it('renderToString', () => {
        expect(r.renderToString(new TextNode('Test'))).toBe('Test');
    });

    it('renderDocument produces a full document', () => {
        const doc = new DocumentNode([new SectionNode(1, 'Title'), new TextNode('Content')]);
        const result = r.renderDocument(doc);
        for (const part of [
            '<!DOCTYPE html>',
            '<html>',
            '<head>',
            '<meta charset="UTF-8">',
            '<title>LaTeX Document</title>',
            '<style>',
            '<body>',
            '</body>',
            '</html>',
        ]) {
            expect(result).toContain(part);
        }
    });

    it('renderDocument(null) is empty', () => {
        expect(r.renderDocument(null)).toBe('');
    });

    it('renderBodyOnly omits the wrapper', () => {
        const doc = new DocumentNode([new SectionNode(1, 'Title'), new TextNode('Content')]);
        const result = r.renderBodyOnly(doc);
        expect(result).not.toContain('<!DOCTYPE html>');
        expect(result).not.toContain('<html>');
        expect(result).toContain('Title');
        expect(result).toContain('Content');
    });

    it('renderBodyOnly(null) is empty', () => {
        expect(r.renderBodyOnly(null)).toBe('');
    });

    it('renderWithOptions applies options', () => {
        const result = r.renderWithOptions(contentDoc(), {
            includeDoctype: true,
            includeStyle: true,
            title: 'Custom Title',
            language: 'en',
            customCSS: 'body { color: red; }',
        });
        expect(result).toContain('<!DOCTYPE html>');
        expect(result).toContain('<title>Custom Title</title>');
        expect(result).toContain('lang="en"');
        expect(result).toContain('body { color: red; }');
    });

    it('renderWithOptions bodyOnly', () => {
        const result = r.renderWithOptions(contentDoc(), { bodyOnly: true });
        expect(result).not.toContain('<!DOCTYPE html>');
        expect(result).toContain('Content');
    });

    it('renderWithOptions without doctype or style', () => {
        const result = r.renderWithOptions(contentDoc(), { includeDoctype: false, includeStyle: false });
        expect(result).not.toContain('<!DOCTYPE html>');
        expect(result).not.toContain('<style>');
    });

    it('renderWithOptions uses default title when empty', () => {
        const result = r.renderWithOptions(contentDoc(), { includeDoctype: true, title: '' });
        expect(result).toContain('<title>LaTeX Document</title>');
    });

    it('renderWithOptions(null) is empty', () => {
        expect(r.renderWithOptions(null, {})).toBe('');
    });

    it('renderWithMathJax injects the MathJax config', () => {
        const result = r.renderWithMathJax(contentDoc());
        // polyfill.io was taken over and serves malware; it must never be emitted.
        expect(result).not.toContain('polyfill.io');
        for (const part of [
            '<script id="MathJax-script"',
            'MathJax = {',
            "inlineMath: [['$', '$']",
            "displayMath: [['$$', '$$']",
        ]) {
            expect(result).toContain(part);
        }
        // Regression guard for String.replace "$$" substitution: the config must
        // keep the doubled dollar signs and the doubled backslashes from Go.
        expect(result).toContain(String.raw`inlineMath: [['$', '$'], ['\\(', '\\)']],`);
        expect(result).toContain(String.raw`displayMath: [['$$', '$$'], ['\\[', '\\]']]`);
        expect(result.split('</head>')).toHaveLength(2);
    });

    it('renderWithMathJax emits delimited math outside <code> so MathJax typesets it (#56)', () => {
        const item = new ItemNode();
        item.children.push(new MathNode('a_1', false));
        const list = new EnvironmentNode(TokenType.BEGIN, 'itemize', '');
        list.children.push(item);
        const doc = new DocumentNode([
            new MathNode('x^2 < y', false),
            new MathNode('\\sum_{i=1}^{n} i', true),
            list,
        ]);
        const body = r.renderWithMathJax(doc).split('<body>')[1];
        expect(body).toContain(String.raw`<span class="math-inline">\(x^2 &lt; y\)</span>`);
        expect(body).toContain(String.raw`<div class="math-display">\[\sum_{i=1}^{n} i\]</div>`);
        expect(body).toContain(String.raw`<li><span class="math-inline">\(a_1\)</span></li>`);
        expect(body).not.toContain('<code>');
    });

    it('keeps math as <code> outside the MathJax export', () => {
        const doc = new DocumentNode([new MathNode('x^2', false)]);
        expect(r.renderWithOptions(doc, { bodyOnly: true }))
            .toBe('<span class="math-inline"><code>x^2</code></span>');
        expect(r.renderWithOptions(doc, { bodyOnly: true, mathDelimiters: true }))
            .toBe(String.raw`<span class="math-inline">\(x^2\)</span>`);
    });

    it.each([
        ['Hello\n\n\nWorld', 'Hello\n\nWorld'],
        ['  \n  Text  \n  ', 'Text'],
        ['Normal text', 'Normal text'],
        ['', ''],
        ['\n\n\n', ''],
    ])('cleanOutput(%j)', (input, expected) => {
        expect(r.cleanOutput(input)).toBe(expected);
    });

    it('getDefaultCSS contains the expected rules', () => {
        const css = getDefaultCSS();
        for (const element of [
            'body {',
            'h1, h2, h3, h4, h5, h6 {',
            'strong {',
            'em {',
            'code {',
            'pre {',
            'table {',
            'th, td {',
            '.math-display {',
            '.math-inline {',
        ]) {
            expect(css).toContain(element);
        }
    });

    describe('default link styles (#141)', () => {
        /** Declarations of the first rule whose selector is exactly `selector`. */
        function declarations(css: string, selector: string): Record<string, string> {
            const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
            const rule = new RegExp('(?:^|})\\s*' + escaped + '\\s*{([^}]*)}').exec(css);
            if (!rule) throw new Error('no rule for ' + selector);
            const result: Record<string, string> = {};
            for (const declaration of rule[1].split(';')) {
                const colon = declaration.indexOf(':');
                if (colon === -1) continue;
                result[declaration.slice(0, colon).trim()] = declaration.slice(colon + 1).trim();
            }
            return result;
        }

        /** WCAG 2.x relative luminance of a `#rrggbb` or `#rgb` colour. */
        function luminance(hex: string): number {
            const digits = hex.length === 4 ? hex.slice(1).replace(/./g, '$&$&') : hex.slice(1);
            const [red, green, blue] = [0, 2, 4].map((start) => {
                const channel = parseInt(digits.slice(start, start + 2), 16) / 255;
                return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
            });
            return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
        }

        function contrast(first: string, second: string): number {
            const [lighter, darker] = [luminance(first), luminance(second)].sort((a, b) => b - a);
            return (lighter + 0.05) / (darker + 0.05);
        }

        it('the contrast helper matches known WCAG ratios', () => {
            expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 5);
            expect(contrast('#fff', '#000')).toBeCloseTo(21, 5);
            expect(contrast('#767676', '#ffffff')).toBeCloseTo(4.54, 2);
            // The colour the stylesheet used before the fix.
            expect(contrast('#3498db', '#ffffff')).toBeCloseTo(3.15, 2);
        });

        it('link colour reaches WCAG AA contrast on white', () => {
            const css = getDefaultCSS();
            const color = declarations(css, 'a').color;
            expect(color).toMatch(/^#[0-9a-f]{6}$/i);
            expect(css).not.toContain('#3498db');
            expect(contrast(color, '#ffffff')).toBeGreaterThanOrEqual(4.5);
        });

        it('link colour reaches WCAG AA contrast on every background the stylesheets set', () => {
            const css = getDefaultCSS();
            const color = declarations(css, 'a').color;
            // The academic preset adds theorem, lemma and proof blocks on a tinted background.
            const allCSS = css + '\n' + academicOptions('Title').customCSS;
            const backgrounds = [...allCSS.matchAll(/background(?:-color)?:\s*(#[0-9a-f]{3,6})\s*;/gi)].map(
                (match) => match[1]
            );
            // Table headers, striped rows, blockquotes, code blocks and the academic blocks.
            expect(backgrounds.length).toBeGreaterThanOrEqual(6);
            expect(backgrounds).toContain('#f0f8ff');
            for (const background of backgrounds) {
                expect([background, contrast(color, background) >= 4.5]).toEqual([background, true]);
            }
        });

        it('links are underlined without hover, and still underlined on hover', () => {
            const css = getDefaultCSS();
            expect(declarations(css, 'a')['text-decoration']).toBe('underline');
            expect(declarations(css, 'a:hover')['text-decoration']).toBe('underline');
        });

        it('custom CSS still comes after the default link rule, so overrides win', () => {
            const customCSS = 'a { color: #000; text-decoration: none; }';
            const html = r.renderWithOptions(contentDoc(), { includeStyle: true, customCSS });
            const defaultRule = html.indexOf(getDefaultCSS());
            expect(defaultRule).toBeGreaterThan(-1);
            expect(html.indexOf(customCSS)).toBeGreaterThan(defaultRule + getDefaultCSS().length - 1);
            expect(html.indexOf(customCSS)).toBeLessThan(html.indexOf('</style>'));
        });
    });

    it.each([
        ['normal text', 'normal text'],
        ['text & symbols', 'text &amp; symbols'],
        ['<tag>', '&lt;tag&gt;'],
        ['"quoted"', '&quot;quoted&quot;'],
        ["'apostrophe'", '&#39;apostrophe&#39;'],
        ['mixed & <symbols> "quotes"', 'mixed &amp; &lt;symbols&gt; &quot;quotes&quot;'],
    ])('htmlEscape(%j)', (input, expected) => {
        expect(htmlEscape(input)).toBe(expected);
    });

    it('RenderOptions has the expected fields', () => {
        const options: RenderOptions = {
            includeDoctype: true,
            includeStyle: true,
            customCSS: 'test',
            title: 'Test Title',
            language: 'en',
            bodyOnly: false,
        };
        expect(options.includeDoctype).toBe(true);
        expect(options.includeStyle).toBe(true);
        expect(options.customCSS).toBe('test');
        expect(options.title).toBe('Test Title');
        expect(options.language).toBe('en');
        expect(options.bodyOnly).toBe(false);
    });

    it('renders a complex document', () => {
        const list = new EnvironmentNode(TokenType.ITEMIZE, 'itemize', '');
        const item1 = new ItemNode();
        item1.children = [new TextNode('First item')];
        list.children = [item1];

        const doc = new DocumentNode([
            new SectionNode(1, 'Introduction'),
            new CommandNode(TokenType.TEXTBF, 'textbf', 'important', ''),
            list,
            new MathNode('E = mc^2', false),
        ]);
        const result = r.renderDocument(doc);

        expect(result).toContain('<h1>Introduction</h1>');
        expect(result).toContain('<strong>important</strong>');
        expect(result).toContain('<ul>');
        expect(result).toContain('<li>First item</li>');
        expect(result).toContain('math-inline');
    });

    it('includes the viewport meta tag', () => {
        expect(r.renderWithOptions(contentDoc(), { includeDoctype: true })).toContain('viewport');
    });
});
