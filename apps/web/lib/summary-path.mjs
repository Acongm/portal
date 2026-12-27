import { documentSlugs } from './document-slugs.mjs';

function listKnownModuleFolders(registry) {
  const folders = new Set();
  for (const domain of registry.domains ?? []) {
    if (domain.hidden) continue;
    for (const category of domain.categories ?? []) {
      for (const mod of category.modules ?? []) {
        folders.add(mod.folder);
      }
    }
    for (const mod of domain.nestedModules ?? []) {
      folders.add(mod.folder);
    }
  }
  return folders;
}

export function filePathToLegacyPagePath(relPath, registry) {
  const publicSlugs = documentSlugs({ path: relPath });
  const parts = publicSlugs ?? relPath.replace(/\.(mdx?)$/i, '').split('/');
  const knownFolders = listKnownModuleFolders(registry);

  let folder = '';
  let folderIndex = -1;
  for (let i = 1; i < parts.length; i += 1) {
    if (knownFolders.has(parts[i])) {
      folder = parts[i];
      folderIndex = i;
    }
  }

  if (!folder) {
    folder = parts[0];
    folderIndex = 0;
  }

  const slugParts = parts.slice(folderIndex + 1);
  if (slugParts.length === 0) {
    return `/${folder}/README.md`;
  }

  const last = slugParts[slugParts.length - 1];
  if (!publicSlugs && /^(index|readme)$/i.test(last)) {
    return `/${folder}/README.md`;
  }

  return `/${folder}/${slugParts.join('/')}.md`.replace(/\/+/g, '/');
}
