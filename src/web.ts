// Browser entry point for the Keystroke playground.
// Bundled to public/js/keystroke.js via `bun run build:web`.
import { convert } from './convert/index.js';
import { analyze, compile, Lexer, outline, parse, Parser, render, tokenize } from './index.js';

export { convert, analyze, compile, outline, parse, render, tokenize };

// Only used while the drawer is open. The parser pulls tokens lazily, so
// measure its actual requests, including lookahead, instead of timing a replay.
class TimedLexer extends Lexer {
    elapsed = 0;

    constructor(source: string, private readonly now: () => number) {
        super(source);
    }

    nextToken() {
        const start = this.now();
        const token = super.nextToken();
        this.elapsed += this.now() - start;
        return token;
    }
}

export function profileAnalysis(source: string, now: () => number) {
    const start = now();
    const lexer = new TimedLexer(source, now);
    lexer.elapsed = now() - start;
    const parser = new Parser(lexer);
    const ast = parser.parse();
    return { ast, diagnostics: parser.getDiagnostics(), lexerMs: lexer.elapsed };
}

if (typeof window !== 'undefined') {
    (window as Window & { Keystroke?: unknown }).Keystroke = { convert, analyze, compile, outline, tokenize, parse, render, profileAnalysis };
}
