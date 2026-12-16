import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { visit } from 'unist-util-visit';

const publicDir = fileURLToPath(new URL('../../../public/', import.meta.url));
const sizeCache = new Map();

function readSize(src) {
  if (!sizeCache.has(src)) {
    sizeCache.set(
      src,
      sharp(publicDir + decodeURI(src.slice(1)))
        .metadata()
        .then(({ width, height }) => ({ width, height })),
    );
  }
  return sizeCache.get(src);
}

/**
 * Markdown body images under /images/ are lazy-loaded, decoded off the main thread,
 * and given their intrinsic size so the page does not shift as they arrive.
 */
export default function rehypeLocalImages() {
  return async (tree) => {
    const pending = [];
    visit(tree, 'element', (node) => {
      const src = node.tagName === 'img' ? node.properties?.src : undefined;
      if (typeof src !== 'string' || !src.startsWith('/images/')) return;
      node.properties.loading = 'lazy';
      node.properties.decoding = 'async';
      pending.push(
        readSize(src).then(({ width, height }) => {
          node.properties.width = width;
          node.properties.height = height;
        }),
      );
    });
    await Promise.all(pending);
  };
}
