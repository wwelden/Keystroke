import { Lexer, decodeHTMLEntities, isLetter, isDigit } from '../../src/html/Lexer';
import { TokenType } from '../../src/html/Token';
import { htmlToLatexBodyOnly } from '../../src/html';

describe('html Lexer', () => {
  it('initializes state on construction', () => {
    const input = '<h1>Test</h1>';
    const l = new Lexer(input);

    expect(l['input']).toBe(input);
    expect(l['position']).toBe(0);
    expect(l['readPosition']).toBe(1);
  });

  describe('nextToken', () => {
    it.each([
      ['<h1>', TokenType.H1],
      ['<p>', TokenType.P],
      ['<strong>', TokenType.STRONG],
      ['<em>', TokenType.EM],
    ])('lexes opening tag %s', (input, type) => {
      const l = new Lexer(input);
      const tok = l.nextToken();
      expect(tok.type).toBe(type);
      expect(tok.literal).toBe(input);
      expect(l.nextToken().type).toBe(TokenType.EOF);
    });

    it.each([
      ['</h1>', TokenType.H1],
      ['</p>', TokenType.P],
    ])('lexes closing tag %s', (input, type) => {
      const l = new Lexer(input);
      expect(l.nextToken().type).toBe(type);
      expect(l.nextToken().type).toBe(TokenType.EOF);
    });

    it('lexes self-closing tags', () => {
      const l = new Lexer('<br/>');
      expect(l.nextToken().type).toBe(TokenType.BR);
    });

    it('keeps attributes in the tag literal', () => {
      const l = new Lexer('<a href="https://example.com" class="link">Link</a>');
      const tok = l.nextToken();
      expect(tok.type).toBe(TokenType.A);
      expect(tok.literal).toBe('<a href="https://example.com" class="link">');
    });

    it('lexes a text run as one token, keeping whitespace', () => {
      const l = new Lexer(' Hello  World\n<b>');
      const tok = l.nextToken();
      expect(tok.type).toBe(TokenType.TEXT);
      expect(tok.literal).toBe(' Hello  World\n');
      expect(l.nextToken().type).toBe(TokenType.B);
    });

    it('decodes entities inside a text run', () => {
      const l = new Lexer('a &amp; b &lt;c&gt;');
      expect(l.nextToken().literal).toBe('a & b <c>');
      expect(l.nextToken().type).toBe(TokenType.EOF);
    });

    it('lexes tags without a LaTeX mapping as TAG_OPEN / TAG_CLOSE', () => {
      const l = new Lexer('<section>x</section>');
      expect(l.nextToken()).toMatchObject({ type: TokenType.TAG_OPEN, literal: '<section>' });
      expect(l.nextToken()).toMatchObject({ type: TokenType.TEXT, literal: 'x' });
      expect(l.nextToken()).toMatchObject({ type: TokenType.TAG_CLOSE, literal: '</section>' });
      expect(l.nextToken().type).toBe(TokenType.EOF);
    });

    it('lexes a sequence of tags and text', () => {
      const l = new Lexer('<h1>Title</h1><p>Content</p>');
      const expected = [
        TokenType.H1,   // <h1>
        TokenType.TEXT, // Title
        TokenType.H1,   // </h1>
        TokenType.P,    // <p>
        TokenType.TEXT, // Content
        TokenType.P,    // </p>
        TokenType.EOF,
      ];
      for (const type of expected) {
        expect(l.nextToken().type).toBe(type);
      }
    });

    it("treats a '<' that does not start a tag as text", () => {
      const l = new Lexer('1 < 2 <3<b>');
      expect(l.nextToken()).toMatchObject({ type: TokenType.TEXT, literal: '1 < 2 <3' });
      expect(l.nextToken().type).toBe(TokenType.B);
    });

    it("reads a comment up to '-->' even if it contains '>'", () => {
      const l = new Lexer('<!-- a > b -->x');
      expect(l.nextToken()).toMatchObject({ type: TokenType.TAG_OPEN, literal: '<!-- a > b -->' });
      expect(l.nextToken()).toMatchObject({ type: TokenType.TEXT, literal: 'x' });
    });

    it('emits no token for the content of <script>, <style> and <title> (#119)', () => {
      const l = new Lexer('<style>p > b { }</style><SCRIPT>a <b> c</SCRIPT><title>T &amp; <i>t</i></title>x');
      expect(l.nextToken()).toMatchObject({ type: TokenType.TAG_OPEN, literal: '<style>' });
      expect(l.nextToken()).toMatchObject({ type: TokenType.TAG_CLOSE, literal: '</style>' });
      expect(l.nextToken()).toMatchObject({ type: TokenType.TAG_OPEN, literal: '<SCRIPT>' });
      expect(l.nextToken()).toMatchObject({ type: TokenType.TAG_CLOSE, literal: '</SCRIPT>' });
      expect(l.nextToken()).toMatchObject({ type: TokenType.TAG_OPEN, literal: '<title>' });
      expect(l.nextToken()).toMatchObject({ type: TokenType.TAG_CLOSE, literal: '</title>' });
      expect(l.nextToken()).toMatchObject({ type: TokenType.TEXT, literal: 'x' });
      expect(l.nextToken().type).toBe(TokenType.EOF);
    });

    it('lexes the rest as usual after a <script> that is never closed', () => {
      const l = new Lexer('<script>a<p>b');
      expect(l.nextToken()).toMatchObject({ type: TokenType.TAG_OPEN, literal: '<script>' });
      expect(l.nextToken()).toMatchObject({ type: TokenType.TEXT, literal: 'a' });
      expect(l.nextToken().type).toBe(TokenType.P);
      expect(l.nextToken()).toMatchObject({ type: TokenType.TEXT, literal: 'b' });
      expect(l.nextToken().type).toBe(TokenType.EOF);

      for (const input of ['<script>', '<script', '<script src="a']) {
        const unterminated = new Lexer(input);
        expect(unterminated.nextToken().type).toBe(TokenType.TAG_OPEN);
        expect(unterminated.nextToken().type).toBe(TokenType.EOF);
      }
    });

    it.each([
      ['<a-widget>', TokenType.TAG_OPEN],
      ['</a-widget>', TokenType.TAG_CLOSE],
      ['<b-btn class="x">', TokenType.TAG_OPEN],
      ['</b-btn >', TokenType.TAG_CLOSE],
      ['<b-icon/>', TokenType.TAG_OPEN],
      ['<p-x>', TokenType.TAG_OPEN],
      ['<i:con>', TokenType.TAG_OPEN],
      ['<u.x>', TokenType.TAG_OPEN],
      ['<a-widget', TokenType.TAG_OPEN],
      ['</b-btn', TokenType.TAG_CLOSE],
    ])('lexes %s as a tag with no LaTeX mapping (#130)', (input, type) => {
      const l = new Lexer(input);
      expect(l.nextToken()).toMatchObject({ type, literal: input });
      expect(l.nextToken().type).toBe(TokenType.EOF);
    });

    it.each([
      ['<br/>', TokenType.BR],
      ['<br />', TokenType.BR],
      ['<p\n>', TokenType.P],
      ['<a\thref="u">', TokenType.A],
      ['<hr\f>', TokenType.HR],
      ['</p >', TokenType.P],
      ['</b\n>', TokenType.B],
      ['<B>', TokenType.B],
      ['<h1', TokenType.H1],
      ['<b"x>y">', TokenType.B],
      ["<a'x' href='u'>", TokenType.A],
    ])('ends the tag name of %j at whitespace, "/", ">", a quote or the end of input (#130)', (input, type) => {
      const l = new Lexer(input);
      expect(l.nextToken()).toMatchObject({ type, literal: input });
      expect(l.nextToken().type).toBe(TokenType.EOF);
    });

    it('pairs the quotes of an attribute glued to the tag name (#130)', () => {
      for (const tag of ['<p\u00A0class="a b">', '<p\u000Bclass=\'a b\'>', '<my-el="a > b">']) {
        const l = new Lexer(tag + 'one<p>two');
        expect(l.nextToken()).toMatchObject({ type: TokenType.TAG_OPEN, literal: tag });
        expect(l.nextToken()).toMatchObject({ type: TokenType.TEXT, literal: 'one' });
        expect(l.nextToken().type).toBe(TokenType.P);
      }
    });

    it('searches for a missing closing tag once, however many tags are unclosed', () => {
      const l = new Lexer('<style>'.repeat(3) + 'x</script>');
      const exec = jest.spyOn(RegExp.prototype, 'exec');
      try {
        while (l.nextToken().type !== TokenType.EOF) {
          // drain
        }
        const searches = exec.mock.contexts.filter(re => (re as RegExp).source.startsWith('<\\/style'));
        expect(searches).toHaveLength(1);
      } finally {
        exec.mockRestore();
      }
    });
  });

  describe('getTokenTypeFromTag', () => {
    const l = new Lexer('');

    it.each([
      ['h1', TokenType.H1],
      ['h2', TokenType.H2],
      ['h3', TokenType.H3],
      ['h4', TokenType.H4],
      ['h5', TokenType.H5],
      ['h6', TokenType.H6],
      ['p', TokenType.P],
      ['div', TokenType.DIV],
      ['span', TokenType.SPAN],
      ['strong', TokenType.STRONG],
      ['b', TokenType.B],
      ['em', TokenType.EM],
      ['i', TokenType.I],
      ['u', TokenType.U],
      ['s', TokenType.S],
      ['sup', TokenType.SUP],
      ['sub', TokenType.SUB],
      ['ul', TokenType.UL],
      ['ol', TokenType.OL],
      ['li', TokenType.LI],
      ['a', TokenType.A],
      ['img', TokenType.IMG],
      ['code', TokenType.CODE],
      ['pre', TokenType.PRE],
      ['table', TokenType.TABLE],
      ['tr', TokenType.TR],
      ['td', TokenType.TD],
      ['th', TokenType.TH],
      ['thead', TokenType.THEAD],
      ['tbody', TokenType.TBODY],
      ['blockquote', TokenType.BLOCKQUOTE],
      ['hr', TokenType.HR],
      ['br', TokenType.BR],
      ['unknown', TokenType.TEXT],
      ['constructor', TokenType.TEXT],
    ])('maps %s to %s', (tag, expected) => {
      expect(l.getTokenTypeFromTag(tag)).toBe(expected);
    });

    it.each([
      ['H1', TokenType.H1],
      ['STRONG', TokenType.STRONG],
      ['Em', TokenType.EM],
      ['TABLE', TokenType.TABLE],
    ])('is case-insensitive for %s', (tag, expected) => {
      expect(l.getTokenTypeFromTag(tag)).toBe(expected);
    });
  });

  describe('readTextContent', () => {
    it.each([
      ['Hello World</p>', 'Hello World'],
      ['Test content<p>', 'Test content'],
      ['', ''],
      ['   Trimmed   <p>', 'Trimmed'],
    ])('reads %j as %j', (input, expected) => {
      expect(new Lexer(input).readTextContent()).toBe(expected);
    });

    it.each([
      ['Hello &amp; World<p>', 'Hello & World'],
      ['&lt;tag&gt;<p>', '<tag>'],
      ['&quot;quoted&quot;<p>', '"quoted"'],
      ['&nbsp;space<p>', 'space'],
    ])('decodes entities in %j', (input, expected) => {
      expect(new Lexer(input).readTextContent()).toBe(expected);
    });
  });

  it.each([
    ['&amp;', '&'],
    ['&lt;', '<'],
    ['&gt;', '>'],
    ['&quot;', '"'],
    ['&apos;', "'"],
    ['&nbsp;', ' '],
    ['&unknown;', '&unknown;'],
  ])('decodeHTMLEntity(%s)', (entity, expected) => {
    expect(new Lexer('').decodeHTMLEntity(entity)).toBe(expected);
  });

  describe('character references (#118)', () => {
    // [reference, decoded]: each must decode the same way in text and in attributes
    const decoded: [string, string][] = [
      // decimal
      ['&#39;', "'"],
      ['&#169;', '\u00A9'],
      ['&#8212;', '\u2014'],
      // hex, with either case of the 'x' and of the digits
      ['&#x41;', 'A'],
      ['&#X41;', 'A'],
      ['&#x2014;', '\u2014'],
      ['&#xe9;', '\u00E9'],
      ['&#xE9;', '\u00E9'],
      // supplementary plane (one code point, two UTF-16 code units)
      ['&#128512;', '\u{1F600}'],
      ['&#x1F600;', '\u{1F600}'],
      ['&#x10FFFF;', '\u{10FFFF}'],
      // zero-padded, past the old 9-character scan cap
      ['&#0000000039;', "'"],
      ['&#x00000000041;', 'A'],
      // invalid code points become U+FFFD
      ['&#0;', '\uFFFD'],
      ['&#x0;', '\uFFFD'],
      ['&#xD800;', '\uFFFD'],
      ['&#xDFFF;', '\uFFFD'],
      ['&#55296;', '\uFFFD'],
      ['&#x110000;', '\uFFFD'],
      ['&#99999999999999999999999;', '\uFFFD'],
      // &#128;-&#159; are the Windows-1252 characters, as in browsers
      ['&#146;', '\u2019'],
      ['&#151;', '\u2014'],
      ['&#x80;', '\u20AC'],
      ['&#129;', '\u0081'],
      // named
      ['&mdash;', '\u2014'],
      ['&ndash;', '\u2013'],
      ['&hellip;', '\u2026'],
      ['&lsquo;', '\u2018'],
      ['&rsquo;', '\u2019'],
      ['&ldquo;', '\u201C'],
      ['&rdquo;', '\u201D'],
      ['&copy;', '\u00A9'],
      ['&reg;', '\u00AE'],
      ['&trade;', '\u2122'],
      ['&euro;', '\u20AC'],
      ['&bull;', '\u2022'],
      ['&rarr;', '\u2192'],
      ['&minus;', '\u2212'],
      ['&OElig;', '\u0152'],
      ['&eacute;', '\u00E9'],
      ['&Eacute;', '\u00C9'],
      ['&yuml;', '\u00FF'],
      ['&nbsp;', '\u00A0'],
    ];

    // Not character references: these stay as written
    const literal = [
      '&#;',
      '&#x;',
      '&#12a;',
      '&#xG1;',
      '&#-1;',
      '&#+1;',
      '&#1.5;',
      '&#1e3;',
      '&#x1F600',     // no ';'
      '&# 39;',
      '&MDASH;',      // names are case-sensitive
      '&unknownentityname;',
      '&constructor;', // Object.prototype keys are not entities
      '&__proto__;',
      '&toString;',
    ];

    it.each(decoded)('decodeHTMLEntity(%s)', (reference, expected) => {
      expect(new Lexer('').decodeHTMLEntity(reference)).toBe(expected);
    });

    it.each(decoded)('decodes %s in a text run', (reference, expected) => {
      const l = new Lexer(`a${reference}b<p>`);
      expect(l.nextToken()).toMatchObject({ type: TokenType.TEXT, literal: `a${expected}b` });
      expect(l.nextToken().type).toBe(TokenType.P);
    });

    it.each(decoded)('decodes %s in an attribute value', (reference, expected) => {
      expect(decodeHTMLEntities(`a${reference}b`)).toBe(`a${expected}b`);
    });

    it.each(literal)('leaves %j alone in text and attributes', (text) => {
      expect(new Lexer(`a${text}b`).nextToken().literal).toBe(`a${text}b`);
      expect(decodeHTMLEntities(`a${text}b`)).toBe(`a${text}b`);
    });

    it('decodes adjacent references, and one right after a literal "&"', () => {
      const input = '&#39;&#x2014;&mdash;&&#38;&amp;#39;';
      const expected = "'\u2014\u2014&&&#39;";
      expect(new Lexer(input).nextToken().literal).toBe(expected);
      expect(decodeHTMLEntities(input)).toBe(expected);
    });

    it('decodes a reference only once (no double decoding)', () => {
      expect(new Lexer('&#38;mdash; &amp;#39; &#38;#38;').nextToken().literal).toBe('&mdash; &#39; &#38;');
      expect(decodeHTMLEntities('&#38;mdash; &amp;#39; &#38;#38;')).toBe('&mdash; &#39; &#38;');
    });

    it('stays linear on long runs that never become a reference', () => {
      const long = '&' + 'a'.repeat(200_000) + ' ' + '&#'.repeat(100_000) + '&' + '0'.repeat(200_000);
      // No wall-clock assertion: a quadratic scan of these 600k characters
      // would run far past Jest's 5 s test timeout.
      expect(new Lexer(long).nextToken().literal).toBe(long);
      expect(decodeHTMLEntities(long)).toBe(long);
    });

    // The issue's acceptance cases, end to end
    it.each([
      ['<p>it&#39;s &#x2014; &mdash;</p>', "it's \u2014 \u2014"],
      ['<p>it&#39;s &#169; &#x41; &mdash; &rsquo;</p>', "it's \u00A9 A \u2014 \u2019"],
      ['<p>&#0;&#xD800;</p>', '\uFFFD\uFFFD'],
      ['<a href="a&#38;b">x</a>', '\\href{a&b}{x}'],
      ['<a href="a&#x26;b&mdash;c">x</a>', '\\href{a&b\u2014c}{x}'],
      ['<a href=a&#38;b>x</a>', '\\href{a&b}{x}'],
    ])('htmlToLatexBodyOnly(%j)', (html, expected) => {
      expect(htmlToLatexBodyOnly(html)).toBe(expected);
    });

    // A decoded character is ordinary text from then on: it is LaTeX-escaped
    // exactly like the same character written literally, and cannot open a tag.
    it.each([
      ['<p>&#92;&#123;&#125;&#36;&#38;&#37;&#35;&#94;&#95;&#126;</p>', '<p>\\{}$&amp;%#^_~</p>'],
      ['<p>&#x5C;textbf&#x7B;x&#x7D;</p>', '<p>\\textbf{x}</p>'],
      ['<pre>&#92;end{lstlisting}</pre>', '<pre>\\end{lstlisting}</pre>'],
      ['<code>a&#95;b</code>', '<code>a_b</code>'],
      // decoded whitespace collapses like written whitespace; U+00A0 does not
      ['<p>a&#32;&#10;&#9;b &#x20; c</p>', '<p>a \n\tb   c</p>'],
      ['<p>a&#160;&#xA0;b</p>', '<p>a&nbsp;&nbsp;b</p>'],
      // attribute values too: a reference adds nothing a written character could not
      ['<a href="x&#125;y&#92;z&#123;&#37;&#35;">t</a>', '<a href="x}y\\z{%#">t</a>'],
      ['<a href="a&#32;b&#10;c">t</a>', '<a href="a b\nc">t</a>'],
      ["<a href='a&#39;b&#34;c'>t</a>", "<a href='a&apos;b&quot;c'>t</a>"],
    ])('%j renders like the literal %j', (references, written) => {
      expect(htmlToLatexBodyOnly(references)).toBe(htmlToLatexBodyOnly(written));
    });

    it('decodes references in the class a listing takes its language from', () => {
      expect(htmlToLatexBodyOnly('<pre class="language-&#103;o">x</pre>')).toContain('[language=go]');
    });

    it('does not let a decoded "<" start a tag', () => {
      expect(htmlToLatexBodyOnly('<p>&#60;b&#62;x&#60;/b&#62; &#x3C;script&#x3E;</p>')).toBe('\\textless{}b\\textgreater{}x\\textless{}/b\\textgreater{} \\textless{}script\\textgreater{}');
    });
  });

  it.each([
    ['a', true],
    ['z', true],
    ['A', true],
    ['Z', true],
    ['_', true],
    ['1', false],
    ['@', false],
    [' ', false],
  ])('isLetter(%j) is %s', (ch, expected) => {
    expect(isLetter(ch)).toBe(expected);
  });

  it.each([
    ['0', true],
    ['9', true],
    ['5', true],
    ['a', false],
    [' ', false],
    ['@', false],
  ])('isDigit(%j) is %s', (ch, expected) => {
    expect(isDigit(ch)).toBe(expected);
  });

  it('peekChar does not advance', () => {
    const l = new Lexer('abc');
    expect(l['peekChar']()).toBe('b');
    expect(l['ch']).toBe('a');
  });

  it('skipWhitespace skips spaces, tabs, newlines and carriage returns', () => {
    const l = new Lexer('   \t\n\rtext');
    l['skipWhitespace']();
    expect(l['ch']).toBe('t');
  });
});
