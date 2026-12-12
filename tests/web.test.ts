import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { runInNewContext } from 'node:vm';
import * as Keystroke from '../src/web';
import { compile, parse, render, tokenize } from '../src/web';
import { loadPlayground } from './playground';
import { TokenType } from '../src/Token';

describe('web tokenize', () => {
    test('returns the whole stream for long documents (#73)', () => {
        const tokens = tokenize('x '.repeat(50001) + 'END');
        expect(tokens.length).toBeGreaterThan(100000);
        expect(tokens[tokens.length - 2]).toMatchObject({ type: TokenType.TEXT, literal: 'END' });
        expect(tokens[tokens.length - 1].type).toBe(TokenType.EOF);
    });

    test('ends short documents with a single EOF', () => {
        const tokens = tokenize('hi');
        expect(tokens.map(t => t.type)).toEqual([TokenType.TEXT, TokenType.EOF]);
    });
});

describe('web render', () => {
    // The playground renders the AST it parsed, so the drawer can reuse it.
    test('render(parse(md)) matches compile(md)', () => {
        const md = '# Title\n\nSome **bold** and $x^2$, a [link](https://example.com), and $5.\n\n- [ ] task\n> quote\n\n```js\ncode\n```\n';
        expect(render(parse(md))).toBe(compile(md));
    });
});

// The "Under the hood" drawer in the playground (public/js/app.js). Assigning
// innerHTML or textContent is what replaces a pane's nodes, so a pane that was
// not written to still holds the same elements.
describe('playground drawer (#136)', () => {
    const LONG = 'x '.repeat(12000);  // 12,001 tokens shown: three pages of 5,000

    type Page = ReturnType<typeof loadPlayground>;
    const writes = (page: Page) => ({
        tokens: page.tokens.htmlWrites,
        ast: page.ast.htmlWrites + page.ast.textWrites,
        html: page.html.textWrites,
    });
    const shownTokens = (page: Page) => page.tokens.innerHTML.split('class="token"').length - 1;

    test('reopening the drawer without an edit keeps every pane', () => {
        const page = loadPlayground({ draft: LONG });
        page.toggleHood();
        expect(shownTokens(page)).toBe(5000);
        const first = writes(page);

        page.closeHood();
        page.toggleHood();
        page.toggleHood();  // the pill closes it too
        page.toggleHood();

        expect(writes(page)).toEqual(first);
        expect(shownTokens(page)).toBe(5000);
    });

    test('compiling the same text again while the drawer is open keeps every pane', () => {
        const page = loadPlayground({ draft: '# Title' });
        page.toggleHood();
        const first = writes(page);

        page.type('# Title');

        expect(writes(page)).toEqual(first);
    });

    test('an edit refreshes every pane', () => {
        const page = loadPlayground({ draft: '# Title' });
        page.toggleHood();
        expect(page.tokens.innerHTML).toContain('Title');

        page.type('**bold** move');

        expect(page.tokens.innerHTML).toContain('<b>TEXT</b> move');
        expect(page.tokens.innerHTML).not.toContain('Title');
        expect(page.ast.innerHTML).toContain('move');
        expect(page.ast.innerHTML).not.toContain('Title');
        expect(page.html.textContent).toBe(Keystroke.compile('**bold** move'));
        // The counts in the pane headings follow.
        expect(page.el('tokens-count').textContent).toBe('5');
        expect(page.el('ast-count').textContent).toBe('5');  // DOCUMENT, PARAGRAPH, BOLD and two TEXT
        expect(page.el('html-count').textContent).toBe(`${Keystroke.compile('**bold** move').length} B`);
    });

    test('an edit made while the drawer is closed shows on the next open', () => {
        const page = loadPlayground({ draft: '# Title' });
        page.toggleHood();
        page.closeHood();

        page.type('**bold** move');
        page.toggleHood();

        expect(page.tokens.innerHTML).toContain('<b>TEXT</b> move');
        expect(page.tokens.innerHTML).not.toContain('Title');
        expect(page.ast.innerHTML).toContain('move');
        expect(page.html.textContent).toBe(Keystroke.compile('**bold** move'));
    });

    test('opening before a typed edit has compiled shows the edit, then its HTML', () => {
        const page = loadPlayground({ draft: '# Title' });
        page.toggleHood();
        page.closeHood();

        page.typeWithoutFrame('**bold** move');
        page.toggleHood();
        expect(page.tokens.innerHTML).toContain('<b>TEXT</b> move');
        expect(page.ast.innerHTML).toContain('move');

        page.runFrame();
        expect(page.html.textContent).toBe(Keystroke.compile('**bold** move'));
    });

    test('a parse failure stays shown across a reopen, and the next edit replaces it', () => {
        const page = loadPlayground({ draft: '# Title', failParseOf: 'boom' });
        page.toggleHood();

        page.type('boom');
        expect(page.ast.textContent).toBe('Could not parse: Error: parser bug');
        expect(page.html.textContent).toContain('Compile error');
        page.closeHood();
        page.toggleHood();
        expect(page.ast.textContent).toBe('Could not parse: Error: parser bug');

        page.type('fine');
        expect(page.ast.textContent).toContain('TEXT fine');
        expect(page.ast.textContent).not.toContain('Could not parse');
        expect(page.html.textContent).toBe(Keystroke.compile('fine'));
    });

    test('going back to the last text that rendered replaces a parse failure', () => {
        const page = loadPlayground({ draft: '# Title', failParseOf: 'boom' });
        page.toggleHood();
        page.type('boom');
        expect(page.ast.textContent).toBe('Could not parse: Error: parser bug');

        page.type('# Title');

        expect(page.ast.textContent).toContain('TEXT Title');
        expect(page.ast.textContent).not.toContain('Could not parse');
        expect(page.tokens.innerHTML).toContain('<b>TEXT</b> Title');
    });

    test('a pane that failed to render is tried again, not kept', () => {
        const page = loadPlayground({ draft: '# Title', failParseOf: 'boom' });
        page.toggleHood();
        page.closeHood();

        // Opened before the edit has compiled, so the drawer parses the text itself.
        page.typeWithoutFrame('boom');
        page.toggleHood();
        expect(page.ast.textContent).toBe('Could not parse: Error: parser bug');

        // The same text parses when the compile runs: the tree must replace the error.
        page.parser.failOn = undefined;
        page.runFrame();
        expect(page.ast.textContent).toContain('TEXT boom');
        expect(page.ast.textContent).not.toContain('Could not parse');
    });

    test('"Show more" and "Show all" still refresh the tokens, and a reopen keeps the page shown', () => {
        const page = loadPlayground({ draft: LONG });
        page.toggleHood();

        page.showTokens('more');
        expect(shownTokens(page)).toBe(10000);
        page.showTokens('all');
        expect(shownTokens(page)).toBe(12001);
        const all = writes(page);

        page.closeHood();
        page.toggleHood();

        expect(writes(page)).toEqual(all);
        expect(shownTokens(page)).toBe(12001);
    });

    test('an edit goes back to the first page of tokens', () => {
        const page = loadPlayground({ draft: LONG });
        page.toggleHood();
        page.showTokens('all');

        page.type(LONG + 'END');

        expect(shownTokens(page)).toBe(5000);
        // The drawer formats its counts for the reader's locale.
        const count = (n: number) => n.toLocaleString();
        expect(page.tokens.innerHTML).toContain(`Showing the first ${count(5000)} of ${count(12002)} tokens.`);
    });
});

// The proof is an iframe with its own stylesheet (PREVIEW_CSS in
// public/js/app.js), so it asks Google Fonts for its own list of faces. The
// browser fakes a weight that the stylesheet uses and the list leaves out.
describe('playground proof fonts (#140)', () => {
    /** The Newsreader faces a Google Fonts URL asks for, each as "ital,opsz,wght". */
    const newsreaderFaces = (source: string) =>
        /family=Newsreader:ital,opsz,wght@([^&'"]+)/.exec(source)?.[1].split(';') ?? [];
    const UPRIGHT_600 = '0,6..72,600';

    test('the proof loads the Newsreader 600 face for its bold headings and text', () => {
        const proof = loadPlayground().el('preview').srcdoc;

        expect(newsreaderFaces(proof)).toContain(UPRIGHT_600);
    });
});

// The source overlay (highlightLine in public/js/app.js) is HTML drawn under a
// transparent textarea, one line of it per line typed. Its text has to be the
// text typed, or the colours drift away from the characters they belong to.
describe('playground source highlighting (#137)', () => {
    /** The overlay for a document, without the newline the page adds after the last line. */
    const overlayOf = (md: string) => {
        const overlay = loadPlayground({ draft: md }).el('highlight');
        return { html: overlay.innerHTML.slice(0, -1), text: overlay.textContent.slice(0, -1) };
    };
    const highlight = (line: string) => overlayOf(line).html;

    const mark = (text: string) => `<span class="hl-m">${text}</span>`;
    const code = (text: string) => `<span class="hl-c">${text}</span>`;
    const em = (text: string) => `<em>${text}</em>`;

    /** What is wrong with the tags in a line of the overlay, or '' when each is closed by its own kind, innermost first. */
    const nestingFault = (html: string) => {
        const open: string[] = [];
        for (const [tag, closing, name] of html.matchAll(/<(\/?)(\w*)[^>]*>/g)) {
            if (!/^<(span class="hl-[a-z]"|\/span|em|\/em)>$/.test(tag)) return `${tag} is not a tag the highlighter writes`;
            if (!closing) open.push(name);
            else if (open.pop() !== name) return `${tag} closes a tag that is not the innermost open one`;
        }
        return open.length ? `<${open.pop()}> is never closed` : '';
    };

    test('emphasis is not looked for inside code spans', () => {
        expect(highlight('`a*b` and `c*d`')).toBe(`${code('`a*b`')} and ${code('`c*d`')}`);
        expect(highlight('$a_b$ and $c_d$')).toBe('<span class="hl-x">$a_b$</span> and <span class="hl-x">$c_d$</span>');
        expect(highlight('`[a](b)`')).toBe(code('`[a](b)`'));
    });

    test('a mark opened before a code span does not close inside it', () => {
        expect(highlight('2 * 3 and `a*b`')).toBe(`2 * 3 and ${code('`a*b`')}`);
        expect(highlight('**a `b** c`')).toBe(`**a ${code('`b** c`')}`);
        expect(highlight('f(_a, `b_`)')).toBe(`f(_a, ${code('`b_`')})`);
        expect(highlight('x $5 and `a$b`')).toBe(`x $5 and ${code('`a$b`')}`);
        expect(highlight('[a `b](c) d`')).toBe(`[a ${code('`b](c) d`')}`);
    });

    test('a mark opened before a link or a math span does not close inside it', () => {
        const link = (text: string, url: string) => `${mark('[')}${text}${mark('](')}<span class="hl-u">${url}</span>${mark(')')}`;

        expect(highlight('*[a](b*c)*')).toBe(`${mark('*')}${em(link('a', 'b*c'))}${mark('*')}`);
        expect(highlight('_x [a](b_c) y_')).toBe(`${mark('_')}${em(`x ${link('a', 'b_c')} y`)}${mark('_')}`);
        expect(highlight('2 * 3 = $2*3$')).toBe('2 * 3 = <span class="hl-x">$2*3$</span>');
        expect(highlight('**a $b** c$')).toBe('**a <span class="hl-x">$b** c$</span>');
    });

    test('bold inside emphasis keeps its marks, and the emphasis stays one span', () => {
        expect(highlight('*a **b** c*')).toBe(`${mark('*')}${em(`a ${mark('**')}b${mark('**')} c`)}${mark('*')}`);
        expect(highlight('_a ~~b~~ *c*_')).toBe(
            `${mark('_')}${em(`a ${mark('~~')}b${mark('~~')} ${mark('*')}${em('c')}${mark('*')}`)}${mark('_')}`);
        expect(highlight('**a ~~b~~ c**')).toBe(`${mark('**')}a ${mark('~~')}b${mark('~~')} c${mark('**')}`);
    });

    test('emphasis right after bold or strikethrough is still found', () => {
        expect(highlight('**a***b*')).toBe(`${mark('**')}a${mark('**')}${mark('*')}${em('b')}${mark('*')}`);
        expect(highlight('~~a~~*b*')).toBe(`${mark('~~')}a${mark('~~')}${mark('*')}${em('b')}${mark('*')}`);
        // A star after two that closed nothing is still not an opener.
        expect(highlight('**a*')).toBe('**a*');
    });

    // A mark that has been found is held out of the line behind a numbered placeholder
    // between two NULs while the rest is searched.
    test('a NUL typed in the text is not taken for a held mark', () => {
        const looksHeld = '\x000\x00 \x001\x00';  // what the first two placeholders look like
        const typed = 'nul \0 and `c\0d` *\0* `e` ' + looksHeld;

        expect(highlight(typed)).toBe(
            `nul \0 and ${code('`c\0d`')} ${mark('*')}${em('\0')}${mark('*')} ${code('`e`')} ${looksHeld}`);
    });

    test('emphasis does not run from a link\'s text into its address', () => {
        expect(highlight('[a*b](c*d)')).toBe(`${mark('[')}a*b${mark('](')}<span class="hl-u">c*d</span>${mark(')')}`);
    });

    test('an uppercase checked box is marked like a lowercase one', () => {
        expect(highlight('- [X] done')).toBe(`${mark('- [X] ')}done`);
        expect(highlight('- [x] done')).toBe(`${mark('- [x] ')}done`);
        expect(highlight('  - [ ] todo')).toBe(`  ${mark('- [ ] ')}todo`);
    });

    test('a list marker is not read as the start of emphasis', () => {
        expect(highlight('* item *x*')).toBe(`${mark('* ')}item ${mark('*')}${em('x')}${mark('*')}`);
    });

    // Held before #137 too: marks inside marks are still found.
    test('code, emphasis and links inside other marks are still highlighted', () => {
        expect(highlight('**bold `code` and _em_**')).toBe(
            `${mark('**')}bold ${code('`code`')} and ${mark('_')}${em('em')}${mark('_')}${mark('**')}`);
        expect(highlight('[*a*](url)')).toBe(
            `${mark('[')}${mark('*')}${em('a')}${mark('*')}${mark('](')}<span class="hl-u">url</span>${mark(')')}`);
        expect(highlight('~~gone~~ and snake_case_name')).toBe(`${mark('~~')}gone${mark('~~')} and snake_case_name`);
        expect(highlight('1. *one*')).toBe(`${mark('1. ')}${mark('*')}${em('one')}${mark('*')}`);
    });

    test('headings, quotes and rules are highlighted whole', () => {
        expect(highlight('## A *b* `c`')).toBe(`${mark('## ')}<span class="hl-h">A *b* \`c\`</span>`);
        expect(highlight('> a *b*')).toBe(`${mark('&gt; ')}<span class="hl-q">a *b*</span>`);
        expect(highlight('---')).toBe(mark('---'));
    });

    test('markup typed in the editor is escaped, in and out of marks', () => {
        const typed = '<img src=x onerror=alert(1)> *<b>* `<i>` [<u>](<script>) **"q" & \'r\'**';

        expect(highlight(typed)).toBe(
            '&lt;img src=x onerror=alert(1)&gt; '
            + `${mark('*')}${em('&lt;b&gt;')}${mark('*')} `
            + `${code('`&lt;i&gt;`')} `
            + `${mark('[')}&lt;u&gt;${mark('](')}<span class="hl-u">&lt;script&gt;</span>${mark(')')} `
            + `${mark('**')}&quot;q&quot; &amp; &#39;r&#39;${mark('**')}`);
        expect(overlayOf(typed).text).toBe(typed);
        // The line types that return early escape too.
        expect(highlight('# <script>alert(1)</script>')).toBe(`${mark('# ')}<span class="hl-h">&lt;script&gt;alert(1)&lt;/script&gt;</span>`);
        expect(highlight('> <b>')).toBe(`${mark('&gt; ')}<span class="hl-q">&lt;b&gt;</span>`);
        expect(highlight('- [X] <b>')).toBe(`${mark('- [X] ')}&lt;b&gt;`);
    });

    test('the overlay reads as the text typed, with every tag closed in order', () => {
        const lines = [
            '`a*b` and `c*d`', '[a*b](c*d)', '- [X] done', '* item *x*',
            '**a `b** c`', '*a `b* c`', '_a `b_ c`', '~~a $b~~ c$', '***a***', '*a **b** c*',
            '*x [a*b](c)', '[a](b*c) and *d*', '[[a](b)](c)', '**a ~~b** c~~', '_a *b_ c*',
            '$5 and $6 *each*', 'a_b_c _d_ __e__', '`unclosed *a* [b](c)', '', '   ', '\t- [x] \t',
            '<b>*a*</b> & `<i>`', '&amp; &lt; "*x*" \'_y_\'',
        ];

        const { html, text } = overlayOf(lines.join('\n'));

        expect(text).toBe(lines.join('\n'));
        expect(html.split('\n').map(nestingFault)).toEqual(lines.map(() => ''));
    });

    test('any mix of marks keeps the text and closes every tag in order', () => {
        // NUL and a digit are in the mix to land next to the placeholders marks are held behind.
        // The fake page keeps a typed NUL in the overlay's text; a browser drops it.
        const PIECES =['*', '**', '_', '~~', '`', '`', '$', '[', ']', '(', ')', '](', ' ', ' ', 'a', 'b1', '<', '>', '&', '"', "'", '\\', '-', '#', '\t', '\0', '1'];
        const STARTS = ['', '', '', '- ', '* ', '- [X] ', '- [ ] ', '2. ', '# ', '> ', '  - ', '---'];
        // A fixed sequence, so a failure can be run again.
        let seed = 137;
        const pick = (from: string[]) => {
            seed = (seed * 48271) % 2147483647;
            return from[seed % from.length];
        };
        const lines = Array.from({ length: 1500 }, () =>
            pick(STARTS) + Array.from({ length: 1 + Number(pick(['3', '8', '14', '24'])) }, () => pick(PIECES)).join(''));

        const { html, text } = overlayOf(lines.join('\n'));

        expect(text).toBe(lines.join('\n'));
        const faults = html.split('\n').map((line, i) => nestingFault(line) && `${JSON.stringify(lines[i])}: ${nestingFault(line)}`);
        expect(faults.filter(Boolean)).toEqual([]);
    });
});

// The drawer's syntax tree (astLines in public/js/app.js): one line per node
// shown, and the count in the pane heading is the number of those lines.
describe('playground syntax tree (#138)', () => {
    test('empty input and edits rebuild disclosures from the cached parse', () => {
        const page = loadPlayground({ draft: 'start' });
        page.type('');
        page.parser.failOn = '';
        page.toggleHood();
        expect(page.ast.textContent).toBe('DOCUMENT document\n');
        expect(page.ast.innerHTML).not.toContain('ast-toggle');
        page.type('**new**');
        expect(page.ast.innerHTML.match(/aria-expanded="true"/g)).toHaveLength(3);
        expect(page.ast.innerHTML).toContain('aria-label="BOLD **, 1 child"');
        expect(page.ast.textContent).toContain('TEXT new');
    });

    test('reopening a parent preserves collapsed children and leaves siblings visible', () => {
        const page = loadPlayground({ draft: '**nested** after' });
        page.toggleHood();
        const rows = [0, 1, 2, 1].map((depth, i) => ({
            dataset: { depth: String(depth) },
            hidden: false,
            expanded: i < 2 ? 'true' : null,
            getAttribute() { return this.expanded; },
            setAttribute(name: string, value: string) {
                expect(name).toBe('aria-expanded');
                this.expanded = value;
            },
        }));
        rows.forEach((row, i) => Object.assign(row, { nextElementSibling: rows[i + 1], parentElement: row, firstElementChild: row }));
        const toggle = (i: number) => page.ast.dispatch('click', { target: { closest: () => rows[i] } });
        toggle(1);
        expect(rows.map(row => row.hidden)).toEqual([false, false, true, false]);
        toggle(0);
        expect(rows.map(row => row.hidden)).toEqual([false, true, true, true]);
        toggle(0);
        expect(rows.map(row => row.hidden)).toEqual([false, false, true, false]);
        expect(page.ast.htmlWrites).toBe(1);
    });

    test('caret finds the innermost repeated word after emoji and edits invalidate old ranges', () => {
        const draft = '😀 same **bold *same***';
        const page = loadPlayground({ draft });
        page.toggleHood();
        const rows = Array.from({ length: 8 }, (_, i) => page.el('row' + i));
        page.ast.children = rows;
        page.moveCaret(draft.lastIndexOf('same') + 1);
        expect(rows[7].attributes.get('aria-current')).toBe('true');
        page.moveCaret(draft.indexOf('*same'));
        expect(rows[6].attributes.get('aria-current')).toBe('true');
        expect(rows[7].attributes.has('aria-current')).toBe(false);
        page.typeWithoutFrame('new');
        expect(rows[6].attributes.has('aria-current')).toBe(false);
        page.moveCaret(1);
        expect(rows.some(row => row.attributes.has('aria-current'))).toBe(false);
    });

    test('selecting a multiline code block uses its exact delimiter range', () => {
        const draft = '😀\n```js\na\nb\n```\nafter';
        const page = loadPlayground({ draft });
        page.toggleHood();
        const button = { dataset: { index: '3' }, parentElement: page.el('block') };
        page.ast.dispatch('click', { target: { closest: (selector: string) => selector === '.ast-source' ? button : null } });
        expect(draft.slice(page.editor.selectionStart, page.editor.selectionEnd)).toBe('```js\na\nb\n```\n');
    });

    test('deep lists keep branch controls at each depth', () => {
        const page = loadPlayground({ draft: Array.from({ length: 100 }, (_, i) => ' '.repeat(i) + '- item').join('\n') });
        page.toggleHood();
        expect(page.ast.innerHTML).toContain('data-depth="201"');
        expect(page.ast.innerHTML.match(/class="ast-toggle"/g)).toHaveLength(201);
    });

    const FENCE = '```\na\nb\nc\n```';

    test('a three-line fence is one line of the tree and one node in the count', () => {
        const page = loadPlayground({ draft: FENCE });
        page.toggleHood();

        expect(page.ast.textContent).toBe('DOCUMENT document\n  CODE_BLOCK a b c\n');
        expect(page.el('ast-count').textContent).toBe('2');
    });

    test('blank lines and indentation inside a fence stay on the node line', () => {
        const page = loadPlayground({ draft: '```\n  a\n\n\tb\r\n    c\n```' });
        page.toggleHood();

        expect(page.ast.textContent).toBe('DOCUMENT document\n  CODE_BLOCK a b c\n');
        expect(page.el('ast-count').textContent).toBe('2');
    });

    test('spacing inside a line of a value is kept as written', () => {
        const page = loadPlayground({ draft: '```\nx  =  1\n\ty\u00a0\u00a0z\n```' });
        page.toggleHood();

        expect(page.ast.textContent).toBe('DOCUMENT document\n  CODE_BLOCK x  =  1 y\u00a0\u00a0z\n');
        expect(page.el('ast-count').textContent).toBe('2');
    });

    test('every kind of line break in a value is taken out', () => {
        const page = loadPlayground({ draft: '```\na\rb\u2028c\u2029d\r\n\r\ne\n```' });
        page.toggleHood();

        expect(page.ast.textContent).toBe('DOCUMENT document\n  CODE_BLOCK a b c d e\n');
        expect(page.el('ast-count').textContent).toBe('2');
    });

    test('the 48-character preview is cut after the line breaks are taken out', () => {
        // Cut first, the second line's indentation would use up the preview.
        const page = loadPlayground({ draft: '```\nfirst\n' + ' '.repeat(60) + 'second\n```' });
        page.toggleHood();

        expect(page.ast.textContent).toBe('DOCUMENT document\n  CODE_BLOCK first second\n');
    });

    test('a long value is still cut to 48 characters', () => {
        const page = loadPlayground({ draft: '```\n' + 'x'.repeat(30) + '\n' + 'y'.repeat(30) + '\n```' });
        page.toggleHood();

        const preview = 'x'.repeat(30) + ' ' + 'y'.repeat(17);
        expect(page.ast.textContent).toBe(`DOCUMENT document\n  CODE_BLOCK ${preview}\n`);
    });

    test('markup inside a multi-line fence is escaped, not rendered', () => {
        const page = loadPlayground({ draft: '```\n<img src=x onerror=alert(1)>\n<b>&amp;</b>\n```' });
        page.toggleHood();

        expect(page.ast.innerHTML).toContain('<b>CODE_BLOCK</b> &lt;img src=x onerror=alert(1)&gt; &lt;b&gt;&amp;amp;&lt;/b&gt;');
        expect(page.ast.innerHTML).not.toContain('<img');
        expect(page.el('ast-count').textContent).toBe('2');
    });

    // Holds before and after #138: a value with no line break in it is shown as it was.
    test('a tree without multi-line values reads as it did, with one line and one count per node', () => {
        const page = loadPlayground({ draft: '# Title\n\n- one\n- two\n\n**bold** `a  b`' });
        page.toggleHood();

        expect(page.ast.textContent).toBe([
            'DOCUMENT document',
            '  HEADER1 #',
            '    TEXT Title',
            '  UNORDERED_LIST -',
            '    LIST_ITEM -',
            '      TEXT',
            '      TEXT one',
            '    LIST_ITEM -',
            '      TEXT',
            '      TEXT two',
            '  PARAGRAPH',
            '    BOLD **',
            '      TEXT bold',
            '    INLINE_CODE `',
            '      TEXT a',
            '      TEXT',
            '      TEXT',
            '      TEXT b',
            '',
        ].join('\n'));
        expect(page.el('ast-count').textContent).toBe('18');
    });

    test('the tree and count follow edits to and from a multi-line fence, and a reopen keeps them', () => {
        const page = loadPlayground({ draft: 'plain' });
        page.toggleHood();
        expect(page.ast.textContent).toBe('DOCUMENT document\n  PARAGRAPH\n    TEXT plain\n');
        expect(page.el('ast-count').textContent).toBe('3');

        page.type(FENCE + '\n\nafter');
        expect(page.ast.textContent).toBe('DOCUMENT document\n  CODE_BLOCK a b c\n  PARAGRAPH\n    TEXT after\n');
        expect(page.el('ast-count').textContent).toBe('4');

        // Unchanged text: the pane is kept, with the count it had.
        const writes = page.ast.htmlWrites;
        const countWrites = page.el('ast-count').textWrites;
        page.closeHood();
        page.toggleHood();
        expect(page.ast.htmlWrites).toBe(writes);
        expect(page.el('ast-count').textWrites).toBe(countWrites);
        expect(page.el('ast-count').textContent).toBe('4');

        page.type('plain');
        expect(page.ast.textContent).toBe('DOCUMENT document\n  PARAGRAPH\n    TEXT plain\n');
        expect(page.el('ast-count').textContent).toBe('3');
    });
});

it('loads the committed browser bundle and compiles Markdown without a module loader', () => {
    const window = {} as { Keystroke: typeof Keystroke };
    const bundle = readFileSync(join(__dirname, '../public/js/keystroke.js'), 'utf8');
    runInNewContext(bundle, { window });
    const markdown = '# Hello\n***world*** and ![photo](a.png)';
    expect(window.Keystroke.analyze("**open").diagnostics[0].range.end.offset).toBe(2);
    expect(window.Keystroke.outline(window.Keystroke.parse(markdown))[0].target).toBe('hello');
    expect(window.Keystroke.profileAnalysis(markdown, () => 0)).toEqual({
        ...window.Keystroke.analyze(markdown), lexerMs: 0,
    });
    expect(window.Keystroke.compile(markdown)).toBe(compile(markdown));
    expect(window.Keystroke.convert('<h1>Hello</h1>', { from: 'html', to: 'markdown' })).toBe('# Hello');
});

describe('live Markdown warnings', () => {
    test('shares one analysis with preview and drawer and clears corrections', () => {
        const page = loadPlayground({ draft: 'clean' });
        const list = page.el('diagnostics');
        expect(list.hidden).toBe(true);
        page.toggleHood();
        page.type('😀 **unfinished\n~~open');
        expect(page.parser.analyses).toBe(2);
        expect(list.hidden).toBe(false);
        expect(list.textContent).toContain('Line 1, column 4');
        expect(list.textContent).toContain('Line 2, column 1');
        expect(list.innerHTML.match(/<b>warning<\/b>/g)).toHaveLength(2);
        expect(page.html.textContent).toContain('**unfinished');
        expect(page.el('diagnostic-status').textContent).toBe('2 Markdown warnings');
        page.type('😀 **finished**\n~~closed~~');
        expect(list.hidden).toBe(true);
        expect(list.innerHTML).toBe('');
        expect(page.el('diagnostic-status').textContent).toBe('');
        expect(page.html.textContent).toContain('<b>finished</b>');
    });

    test('jumps to the selected warning and ignores stale buttons while typing', () => {
        const page = loadPlayground({ draft: '**first\n😀 ~~second' });
        const jump = () => page.el('diagnostics').dispatch('click', {
            target: { closest: () => ({ dataset: { diagnostic: '1' } }) },
        });
        jump();
        expect(page.editor.value.slice(page.editor.selectionStart, page.editor.selectionEnd)).toBe('~~');
        page.typeWithoutFrame('new');
        page.moveCaret(1);
        jump();
        expect(page.editor.selectionStart).toBe(1);
    });
});

describe('playground compiler timings', () => {
    test('closed runs avoid token clocks and opening uses the cached result', () => {
        const now = jest.fn().mockReturnValueOnce(5).mockReturnValueOnce(8).mockReturnValueOnce(10);
        const page = loadPlayground({ draft: 'hello', now });
        page.toggleHood();
        expect(page.el('hood-ms').textContent).toBe('Lex + parse 3.00 ms · Render 2.00 ms · Total 5.00 ms · Edit to split lex and parse');
        expect(now).toHaveBeenCalledTimes(3);
        expect(page.parser.analyses).toBe(1);
    });

    test('subtracts lazy lexer calls from analysis and excludes UI work', () => {
        let tick = 0;
        const page = loadPlayground({ draft: 'initial', now: () => tick++ });
        page.toggleHood();
        page.type('');
        // Lexer construction and three lookahead tokens take one tick each.
        expect(page.el('hood-ms').textContent).toBe('Lex 4.00 ms · Parse 5.00 ms · Render 1.00 ms · Total 10.00 ms');
        expect(page.parser.analyses).toBe(2);
        page.type('a b');
        expect(page.el('hood-ms').textContent).toBe('Lex 7.00 ms · Parse 8.00 ms · Render 1.00 ms · Total 16.00 ms');
        expect(page.el('stats').textContent).toContain('compiled in 16.00 ms');
        page.closeHood();
        const before = tick;
        page.type('closed again');
        expect(tick - before).toBe(3);
    });

    test('failed analysis replaces old measurements and the next edit recovers', () => {
        const page = loadPlayground({ draft: 'initial', failParseOf: 'bad' });
        page.toggleHood();
        page.type('bad');
        expect(page.el('hood-ms').textContent).toBe('compile error');
        page.type('**unfinished');
        expect(page.el('hood-ms').textContent).toContain('Total 0.00 ms');
        expect(page.el('diagnostics').textContent).toContain('Unmatched');
    });
});
