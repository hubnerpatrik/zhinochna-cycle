// scripts/preload-chunks.js — a Vite build plugin: start downloading the app's lazy chunks at once.
// ─────────────────────────────────────────────
// bootstrap.js imports app.js (and, in the new look, garden/index.js) only after the session check,
// the token and the account state have come back. Fetched only then, the code waits for three round
// trips first (3G: the new look was usable after 5.7 s, 3.6 s with these hints). modulepreload only
// downloads and parses: nothing runs, so the store still binds to the signed-in account (store-gate.js).
// The garden is hinted only when the root already wears the new look (index.html's variant script).
// Low fetch priority: the loading screen's own CSS, entry and fonts still come first.

const endsWith = (chunk, path) => Boolean(chunk?.facadeModuleId?.replaceAll('\\', '/').endsWith(path));

function findChunk(bundle, path) {
  return Object.values(bundle).find(item => item.type === 'chunk' && endsWith(item, path)) ?? null;
}

/** The chunk and the chunks it imports, minus those the entry loads anyway. */
function withImports(bundle, chunk, skip) {
  const files = [chunk.fileName, ...(chunk.imports ?? [])];
  return files.filter(file => bundle[file] && !skip.has(file));
}

/** The tags for index.html: modulepreload links for the app, a guarded script for the garden. */
export function preloadTags(bundle, base = '/') {
  const app = findChunk(bundle, '/app.js');
  if (!app) return '';
  const entry = Object.values(bundle).find(item => item.type === 'chunk' && item.isEntry) ?? findChunk(bundle, '/index.html');
  const loaded = new Set(entry ? [entry.fileName, ...(entry.imports ?? [])] : []);
  const appFiles = withImports(bundle, app, loaded);
  const tags = appFiles.map(file => `<link rel="modulepreload" crossorigin fetchpriority="low" href="${base}${file}">`);
  const garden = findChunk(bundle, '/garden/index.js');
  if (garden) {
    const skip = new Set([...loaded, ...appFiles]);
    const links = [
      ...withImports(bundle, garden, skip).map(file => ['modulepreload', `${base}${file}`]),
      ...[...(garden.viteMetadata?.importedCss ?? [])].map(file => ['preload', `${base}${file}`, 'style']),
    ];
    tags.push(`<script>
    (function () {
      if (!document.documentElement.classList.contains('d-active')) return;
      ${JSON.stringify(links)}.forEach(function (item) {
        var link = document.createElement('link');
        link.rel = item[0]; link.href = item[1]; link.crossOrigin = ''; link.fetchPriority = 'low';
        if (item[2]) link.as = item[2];
        document.head.appendChild(link);
      });
    })();
  </script>`);
  }
  return tags.join('\n  ');
}

/** Vite plugin: adds preloadTags() before </head> of the built index.html. */
export function preloadChunks() {
  let base = '/';
  return {
    name: 'cycle-preload-chunks',
    apply: 'build',
    configResolved(config) { base = config.base; },
    transformIndexHtml: {
      order: 'post',
      handler(html, { bundle }) {
        const tags = bundle ? preloadTags(bundle, base) : '';
        return tags ? html.replace('</head>', `  ${tags}\n</head>`) : html;
      },
    },
  };
}
