// Browser entry point for the Keystroke playground.
// Bundled to public/js/keystroke.js via `bun run build:web`.
//
// The playground calls parse and render separately (rather than compile) so the
// Under the hood drawer can reuse the AST instead of parsing the text again.
import { analyze, compile, outline, parse, render, tokenize } from './index.js';

export { analyze, compile, outline, parse, render, tokenize };

if (typeof window !== 'undefined') (window as any).Keystroke = { analyze, compile, outline, tokenize, parse, render };
