/**
 * Every component used in a screen is defined or imported: a missing one (e.g. after removing a
 * library) only shows when the screen opens, as the error screen. Checked here on all the code.
 */
import fs from 'fs';
import path from 'path';
import { parse } from '@babel/parser';
import traverse from '@babel/traverse';

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (fs.statSync(full).isDirectory()) return sourceFiles(full);
    return /\.(js|jsx|ts|tsx)$/.test(name) && !/\.test\./.test(name) ? [full] : [];
  });
}

const rootName = (node: any): string | null =>
  node.type === 'JSXIdentifier' ? node.name : node.type === 'JSXMemberExpression' ? rootName(node.object) : null;

it('uses only components that are defined or imported', () => {
  const missing: string[] = [];
  for (const file of sourceFiles(__dirname)) {
    const ast = parse(fs.readFileSync(file, 'utf8'), {
      sourceType: 'module',
      plugins: ['jsx', 'typescript', 'decorators-legacy', 'classProperties'],
    });
    (traverse as any).default
      ? (traverse as any).default(ast, visitor(file))
      : (traverse as any)(ast, visitor(file));
  }
  function visitor(file: string) {
    return {
      JSXOpeningElement(p: any) {
        const name = rootName(p.node.name);
        if (name && /^[A-Z]/.test(name) && !p.scope.hasBinding(name)) {
          missing.push(`${path.relative(__dirname, file)}:${p.node.loc.start.line} ${name}`);
        }
      },
    };
  }
  expect(missing).toEqual([]);
});
