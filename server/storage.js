import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Private file storage service.
 * Files are written outside any public/static directory using opaque storage keys.
 * No public URLs are ever exposed.
 */
export function createPrivateStorage(baseDir = path.resolve('private_storage')) {
  const resolvedBase = path.resolve(baseDir);
  fs.mkdirSync(resolvedBase, { recursive: true });

  function resolveSafePath(storageKey) {
    if (!storageKey || typeof storageKey !== 'string') {
      throw new Error('Invalid storageKey');
    }
    // Restrict storageKey to safe characters to avoid path traversal
    if (!/^[a-zA-Z0-9._-]+$/.test(storageKey)) {
      throw new Error('Unsafe storageKey');
    }
    const target = path.resolve(resolvedBase, storageKey);
    if (!target.startsWith(resolvedBase + path.sep)) {
      throw new Error('Path traversal rejected');
    }
    return target;
  }

  function saveFile(buffer, extension = '') {
    const cleanExt = extension.startsWith('.') ? extension.toLowerCase() : `.${extension.toLowerCase()}`;
    const storageKey = `${crypto.randomUUID()}${cleanExt === '.' ? '' : cleanExt}`;
    const target = resolveSafePath(storageKey);
    fs.writeFileSync(target, buffer);
    return storageKey;
  }

  function readFile(storageKey) {
    const target = resolveSafePath(storageKey);
    if (!fs.existsSync(target)) {
      return null;
    }
    return fs.readFileSync(target);
  }

  function deleteFile(storageKey) {
    if (!storageKey) return;
    const target = resolveSafePath(storageKey);
    if (fs.existsSync(target)) {
      fs.unlinkSync(target);
    }
  }

  return {
    baseDir: resolvedBase,
    saveFile,
    readFile,
    deleteFile,
  };
}
