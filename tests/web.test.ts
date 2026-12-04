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
        expect(page.el('ast-count').textContent).toBe('4');  // DOCUMENT, BOLD and two TEXT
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
