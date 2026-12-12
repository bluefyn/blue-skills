import { realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

// Node resolves symlinks in import.meta.url but keeps the original invocation path in argv[1].
export function isMain(url) {
  try {
    return url === pathToFileURL(realpathSync(process.argv[1])).href;
  } catch {
    return false;
  }
}
