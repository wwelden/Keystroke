import * as L from '../latex/Ast.js';
import { type Document } from './model.js';
export declare function fromLatex(root: L.DocumentNode, target?: 'markdown'): Document;
