// Prints the notes of one SDK release from the changelog the website serves as Markdown, for the GitHub Release
// that publish.yml creates on a tag. The changelog is the one record of what each release changed, so a version
// it does not hold yet stops the job instead of publishing a release with no notes.
// Usage: node scripts/release-notes.mjs <version> [changelog Markdown address]
const SITE = 'https://tensorpass.app';
const CHANGELOG = `${SITE}/docs/changelog`;

// A section opens with `## <version>, <date> [#<anchor>]` and runs to the next heading of the same level.
function releaseSection(markdown, version) {
  const lines = markdown.split('\n');
  const start = lines.findIndex((line) => line.startsWith(`## ${version}, `));
  if (start === -1) {
    return null;
  }
  const length = lines.slice(start + 1).findIndex((line) => line.startsWith('## '));
  const end = length === -1 ? lines.length : start + 1 + length;
  const anchor = /\[#([^\]]+)\]\s*$/.exec(lines[start])?.[1];
  return { anchor, body: lines.slice(start + 1, end).join('\n').trim() };
}

// The site writes its own pages as paths, which GitHub would resolve against the repository.
function absoluteLinks(markdown) {
  return markdown.replaceAll('](/', `](${SITE}/`);
}

// The site ends each heading with its anchor, as in `### Added [#added]`, which GitHub would show as text.
function plainHeadings(markdown) {
  return markdown.replaceAll(/^(#{3,6} .*?)\s*\[#[^\]]+\]\s*$/gm, '$1');
}

const [version, source = `${CHANGELOG}.md`] = process.argv.slice(2);
if (!version) {
  throw new Error('Usage: node scripts/release-notes.mjs <version> [changelog Markdown address]');
}
const response = await fetch(source);
if (!response.ok) {
  throw new Error(`${source} answered ${response.status}`);
}
const section = releaseSection(await response.text(), version);
if (!section) {
  throw new Error(`${source} has no section for ${version}. Publish the changelog entry, then run the job again.`);
}
const link = section.anchor ? `${CHANGELOG}#${section.anchor}` : CHANGELOG;
console.log(`${plainHeadings(absoluteLinks(section.body))}\n\nThe full changelog: ${link}`);
