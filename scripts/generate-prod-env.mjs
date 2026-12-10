import { readFile, writeFile } from 'node:fs/promises';
import ts from 'typescript';

function publicUrl(name, api = false) {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  const url = new URL(value);
  if (
    url.protocol !== 'https:' ||
    /^(localhost|127\.0\.0\.1|\[::1\])$/.test(url.hostname) ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  )
    throw new Error(`${name} must be a public HTTPS URL without credentials, query, or fragment`);
  if (api && !url.pathname.endsWith('/api/v1')) throw new Error('API_BASE_URL must end in /api/v1');
  return url;
}
const api = publicUrl('API_BASE_URL', true);
const paymentReturn = publicUrl('PAYMENT_RETURN_BASE_URL');
const path = 'src/environments/environment.prod.ts';
const source = ts.createSourceFile(
  path,
  await readFile(path, 'utf8'),
  ts.ScriptTarget.Latest,
  true,
);
const values = {
  apiBaseUrl: api.href,
  backendOrigin: api.origin,
  paymentReturnBaseUrl: paymentReturn.href.replace(/\/$/, ''),
};
const transformer = (context) => (root) =>
  ts.visitNode(root, function visit(node) {
    if (
      ts.isPropertyAssignment(node) &&
      ts.isIdentifier(node.name) &&
      Object.hasOwn(values, node.name.text)
    )
      return ts.factory.updatePropertyAssignment(
        node,
        node.name,
        ts.factory.createStringLiteral(values[node.name.text]),
      );
    return ts.visitEachChild(node, visit, context);
  });
const result = ts.transform(source, [transformer]);
await writeFile(path, ts.createPrinter().printFile(result.transformed[0]), 'utf8');
result.dispose();
