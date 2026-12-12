# Compiler benchmark baseline

The initial v1.2 run used the fixtures in [benchmark.mjs](benchmark.mjs).
Markdown uses nested script parentheses. HTML and LaTeX use nested bold
formatting. The large fixtures repeat complete blocks to reach at least
100 KiB. Each sample times a batch of calls, then divides by the batch size.
Run `bun run build && bun run benchmark` under the same conditions to compare
revisions. CPU load and JavaScript warmup affect these measurements.

Node v24.24.0 (linux x64), 5 warmups, 21 samples

| Pipeline | Fixture | Bytes | Calls/sample | Median ms/call | MiB/s |
|---|---|---:|---:|---:|---:|
| Markdown | small | 50 | 100 | 0.0083 | 5.75 |
| Markdown | 100 KiB | 102400 | 1 | 11.1965 | 8.72 |
| Markdown | 128 levels | 517 | 10 | 0.0559 | 8.82 |
| HTML | small | 68 | 100 | 0.0226 | 2.86 |
| HTML | 100 KiB | 102408 | 1 | 35.2562 | 2.77 |
| HTML | 128 levels | 901 | 10 | 0.0893 | 9.62 |
| LaTeX | small | 57 | 100 | 0.0147 | 3.69 |
| LaTeX | 100 KiB | 102429 | 1 | 22.7078 | 4.30 |
| LaTeX | 128 levels | 1157 | 10 | 0.0559 | 19.75 |
