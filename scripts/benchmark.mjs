import { performance } from 'node:perf_hooks';
import { compile } from '../dist/index.js';
import { htmlToLatexBodyOnly } from '../dist/html/index.js';
import { latexToHtmlBodyOnly } from '../dist/latex/index.js';

const pipelines = [
    ['Markdown', compile, '# Notes\n\nA **word** and [link](page).\n- [x] task\n\n', 'x^(', ')'],
    ['HTML', htmlToLatexBodyOnly, '<h1>Notes</h1><p>A <b>word</b> &amp; a <a href="page">link</a>.</p>\n', '<b>', '</b>'],
    ['LaTeX', latexToHtmlBodyOnly, '\\section{Notes}\nA \\textbf{word} \\& a \\href{page}{link}.\n\n', '\\textbf{', '}'],
];
const warmup = 5;
const samples = 21;
console.log(`Node ${process.version} (${process.platform} ${process.arch}), ${warmup} warmups, ${samples} samples`);
console.log('| Pipeline | Fixture | Bytes | Calls/sample | Median ms/call | MiB/s |');
console.log('|---|---|---:|---:|---:|---:|');
for (const [name, convert, unit, open, close] of pipelines) {
    for (const [label, source, calls] of [
        ['small', unit, 100],
        ['100 KiB', unit.repeat(Math.ceil(102400 / unit.length)), 1],
        ['128 levels', open.repeat(128) + 'value' + close.repeat(128), 10],
    ]) {
        const bytes = Buffer.byteLength(source);
        const times = [];
        for (let i = -warmup; i < samples; i++) {
            const start = performance.now();
            for (let j = 0; j < calls; j++) convert(source);
            if (i >= 0) times.push((performance.now() - start) / calls);
        }
        const median = times.sort((a, b) => a - b)[Math.floor(samples / 2)];
        const throughput = bytes * 1000 / median / (1024 * 1024);
        console.log(`| ${name} | ${label} | ${bytes} | ${calls} | ${median.toFixed(4)} | ${throughput.toFixed(2)} |`);
    }
}
