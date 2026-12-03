/**
 * Deploys the web app to Vercel: `npm run deploy:web` for production, `npm run deploy:web -- --preview`
 * for a preview link that leaves the live site alone.
 *
 * 1. Exports the static site to dist/.
 * 2. Moves dist/assets/node_modules (fonts and icon fonts) to dist/assets/vendor. The Vercel CLI
 *    never uploads folders named node_modules, so without this the live site falls back to
 *    Times New Roman and icons disappear. A rewrite keeps the old paths the bundle asks for working.
 * 3. Writes dist/vercel.json: clean URLs, plus a rewrite for each dynamic route
 *    (/listing/abc -> listing/[id].html).
 * 4. Deploys dist/ with the project link in .vercel/ (run `vercel link` at the repo root once).
 */
import { execSync } from 'node:child_process';
import { cpSync, existsSync, readdirSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const root = join(import.meta.dirname, '..');
const dist = join(root, 'dist');
const run = (command, cwd = root) => execSync(command, { cwd, stdio: 'inherit' });

run('npx expo export -p web');

const vendored = join(dist, 'assets', 'node_modules');
if (existsSync(vendored)) renameSync(vendored, join(dist, 'assets', 'vendor'));

function htmlFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return htmlFiles(path);
    return name.endsWith('.html') ? [relative(dist, path).split(sep).join('/')] : [];
  });
}

const routeRewrites = htmlFiles(dist)
  .filter((file) => /\[\w+\]/.test(file))
  .map((file) => {
    const route = file.replace(/\.html$/, '');
    // Destinations keep the brackets and drop .html (cleanUrls serves the file).
    return { source: '/' + route.replace(/\[(\w+)\]/g, ':$1'), destination: '/' + route };
  });

writeFileSync(
  join(dist, 'vercel.json'),
  JSON.stringify(
    {
      cleanUrls: true,
      rewrites: [{ source: '/assets/node_modules/:path*', destination: '/assets/vendor/:path*' }, ...routeRewrites],
    },
    null,
    2
  )
);

if (!existsSync(join(root, '.vercel', 'project.json'))) {
  console.error('No Vercel project link. Run `vercel link` in the repo root first.');
  process.exit(1);
}
cpSync(join(root, '.vercel'), join(dist, '.vercel'), { recursive: true });
const preview = process.argv.includes('--preview');
run(preview ? 'vercel deploy --yes' : 'vercel deploy --prod --yes', dist);
