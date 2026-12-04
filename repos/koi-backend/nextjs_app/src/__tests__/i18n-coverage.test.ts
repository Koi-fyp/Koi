/** @jest-environment node */
import fs from 'fs';
import path from 'path';
import ts from 'typescript';
import { ur } from '@/lib/i18n/ur';
it('covers static UI copy passed to translation in every companion-owned route and component', () => {
  const roots = ['src/app/(authenticated)', 'src/app/onboarding', 'src/app/sign-in', 'src/components/chat', 'src/components/companion', 'src/components/onboarding', 'src/components/layout', 'src/components/progress', 'src/components/data-portability', 'src/components/auth', 'src/components/voice'];
  const files: string[] = ['src/app/page.tsx', 'src/app/about/page.tsx', 'src/app/how-it-works/page.tsx'], missing = new Set<string>();
  const walkFiles = (dir: string) => { for (const item of fs.readdirSync(dir, { withFileTypes: true })) { const file = path.join(dir, item.name); if (item.isDirectory()) walkFiles(file); else if (file.endsWith('.tsx')) files.push(file); } };
  roots.forEach(walkFiles);
  for (const file of files) {
    const source = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
    const walk = (node: ts.Node) => {
      if (ts.isCallExpression(node) && node.expression.getText(source) === 't' && node.arguments[0] && ts.isStringLiteral(node.arguments[0])) {
        const key = node.arguments[0].text.replace(/\s+/g, ' ').trim();
        if (key.length > 1 && /[A-Za-z]/.test(key) && !ur[key]) missing.add(key);
      }
      ts.forEachChild(node, walk);
    }; walk(source);
  }
  expect([...missing]).toEqual([]);
});
