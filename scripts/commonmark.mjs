import { readFileSync, writeFileSync } from 'node:fs';
import { compile } from '../dist/index.js';

// Unmodified examples from https://spec.commonmark.org/0.31.2/spec.json
// Copyright John MacFarlane, CC BY-SA 4.0. See README.md.
const fixture = new URL('../tests/commonmark/spec-0.31.2.json', import.meta.url);
const baseline = new URL('baseline.json', fixture);
const examples = JSON.parse(readFileSync(fixture, 'utf8'));
const sections = new Map();
const results = { exact: [], variant: [] };

// Keep this deliberately narrow. Only allow the single-paragraph wrapper,
// end-of-line break and b/i tag spellings used by the current renderer.
function isVariant(actual, expected) {
    const paragraph = /^<p>([^\n]*)<\/p>\n$/.exec(expected);
    if (!paragraph) return false;
    const body = paragraph[1].replace(/<(\/?)strong>/g, '<$1b>').replace(/<(\/?)em>/g, '<$1i>');
    return actual === body + '<br>\n';
}

for (const { section, example, markdown, html } of examples) {
    const actual = compile(markdown);
    const status = actual === html ? 'exact' : isVariant(actual, html) ? 'variant' : 'fail';
    if (!sections.has(section)) sections.set(section, { exact: [], variant: [], fail: [] });
    sections.get(section)[status].push(example);
    if (status !== 'fail') results[status].push(example);
}

function report(name, { exact, variant, fail }) {
    const total = exact.length + variant.length + fail.length;
    const pct = (100 * exact.length / total).toFixed(1);
    console.log(`${name}: ${exact.length}/${total} exact (${pct}%), ${variant.length} formatting variants, ${fail.length} failures`);
    if (name !== 'Total' && fail.length) console.log('  Failed IDs:', fail.join(', '));
}
for (const [name, counts] of sections) report(name, counts);
report('Total', { ...results, fail: [...sections.values()].flatMap(s => s.fail) });

if (process.argv.includes('--update')) {
    writeFileSync(baseline, JSON.stringify(results, null, 2) + '\n');
} else {
    const previous = JSON.parse(readFileSync(baseline, 'utf8'));
    const lostExact = previous.exact.filter(id => !results.exact.includes(id));
    const lostVariant = previous.variant.filter(id => !results.variant.includes(id) && !results.exact.includes(id));
    if (lostExact.length || lostVariant.length) {
        console.error('CommonMark regressions:', [...lostExact, ...lostVariant].join(', '));
        process.exitCode = 1;
    }
}
