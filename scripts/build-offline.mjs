// Assemble a portable page in memory so the normal dist/ deployment stays untouched.
import { build } from 'vite';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const result = await build({
  build: {
    write: false,
    modulePreload: false,
    rolldownOptions: { output: { codeSplitting: false } },
  },
});
const output = (Array.isArray(result) ? result[0] : result).output;
const scripts = output.filter(entry => entry.type === 'chunk');
const styles = output.filter(entry => entry.fileName.endsWith('.css'));
const index = output.find(entry => entry.fileName === 'index.html');
if (!index || scripts.length !== 1 || styles.length !== 1 || output.length !== 3) {
  throw new Error('Unexpected build assets. Check for external files before distributing offline.');
}
const html = String(index.source)
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + styles[0].source + '</style>')
  .replace(/<script type="module"[^>]+src="[^"]+\.js"[^>]*><\/script>/, () =>
    '<script type="module">\n' + scripts[0].code.replace(/<\/script/gi, '<\\/script') + '\n</script>');
if (html.includes(scripts[0].fileName) || html.includes(styles[0].fileName)) {
  throw new Error('The HTML still references external build assets.');
}
const target = resolve('dist-offline');
await mkdir(target, { recursive: true });
await writeFile(resolve(target, 'GitSave.html'), html);
console.log('Created dist-offline/GitSave.html');
