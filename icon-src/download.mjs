import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
const checksums = JSON.parse(await readFile(new URL('./checksums.json', import.meta.url), 'utf8'));
await mkdir(new URL('./icons/', import.meta.url), { recursive: true });
for (const [name, expected] of Object.entries(checksums)) {
  const response = await fetch(`https://animate-ui.com/r/icons-lucide-${name}.json`);
  if (!response.ok) throw new Error(`Impossible de télécharger ${name}: ${response.status}`);
  const data = await response.json();
  const source = data.files?.[0]?.content;
  if (!source || createHash('sha256').update(source).digest('hex') !== expected) throw new Error(`La source de ${name} a changé : vérifier avant de mettre à jour.`);
  await writeFile(new URL(`./icons/${name}.tsx`, import.meta.url), source);
}
