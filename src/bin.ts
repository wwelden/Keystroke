#!/usr/bin/env node
// Executable for the `keystroke` bin (dist/bin.js) and `bun src/bin.ts`.
import { main } from './cli.js';

process.exitCode = main(process.argv.slice(2));
