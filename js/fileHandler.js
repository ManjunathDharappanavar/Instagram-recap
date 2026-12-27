/* ============================================================
   InstaWrapped 2026 — File Handler (100% Local & In-Memory)
   ============================================================ */

window.InstaWrapped = window.InstaWrapped || {};

window.InstaWrapped.fileHandler = (() => {
  const MAX_RECOMMENDED_BYTES = 500 * 1024 * 1024; // 500 MB soft warning
  const VALID_EXTENSIONS = ['.zip'];
  const VALID_MIMES = new Set([
    'application/zip',
    'application/x-zip-compressed',
    'application/x-zip',
    'multipart/x-zip',
    'application/octet-stream',
    ''
  ]);

  let currentFile = null;
  const activeObjectUrls = new Set();

  /**
   * Formats bytes into a readable string (KB / MB / GB).
   */
  function formatFileSize(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
    return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  }

  /**
   * Checks the first 4 bytes of a File for a ZIP magic signature.
   * Covers standard PK\x03\x04, empty archive PK\x05\x06, and spanned PK\x07\x08.
   */
  async function hasZipMagicBytes(file) {
    try {
      const headerBuffer = await file.slice(0, 4).arrayBuffer();
      const bytes = new Uint8Array(headerBuffer);
      if (bytes.length < 4) return false;
      const isPK = bytes[0] === 0x50 && bytes[1] === 0x4b;
      if (!isPK) return false;
      const isLocal = bytes[2] === 0x03 && bytes[3] === 0x04;
      const isEmpty = bytes[2] === 0x05 && bytes[3] === 0x06;
      const isSpanned = bytes[2] === 0x07 && bytes[3] === 0x08;
      return isLocal || isEmpty || isSpanned;
    } catch {
      return false;
    }
  }

  /**
   * Validates a user-selected File object before allowing processing.
   * Returns { valid, file, errorTitle, errorMessage, warning }.
   */
  async function validateZipFile(file) {
    if (!file) {
      return {
        valid: false,
        errorTitle: 'No file selected',
        errorMessage: 'Please choose your Instagram ZIP archive to continue.'
      };
    }

    const lowerName = (file.name || '').toLowerCase();
    const hasValidExt = VALID_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    const hasValidMime = VALID_MIMES.has((file.type || '').toLowerCase());

    if (!hasValidExt) {
      return {
        valid: false,
        errorTitle: 'Unsupported file type',
        errorMessage: 'Please upload the original .zip archive downloaded from Instagram (not an unzipped folder, HTML, or single JSON file).'
      };
    }

    if (file.size === 0) {
      return {
        valid: false,
        errorTitle: 'Empty file',
        errorMessage: 'This ZIP file appears to be empty (0 bytes). Please re-download your Instagram data archive.'
      };
    }

    if (!hasValidMime) {
      return {
        valid: false,
        errorTitle: 'Invalid archive format',
        errorMessage: 'The selected file does not look like a standard ZIP archive. Please choose the unmodified file from Instagram.'
      };
    }

    const validSignature = await hasZipMagicBytes(file);
    if (!validSignature) {
      return {
        valid: false,
        errorTitle: 'Corrupted or invalid ZIP file',
        errorMessage: 'This file ends in .zip, but its contents do not match a valid ZIP archive. It may be incomplete or corrupted — try downloading it again.'
      };
    }

    let warning = null;
    if (file.size > MAX_RECOMMENDED_BYTES) {
      warning = `Large archive (${formatFileSize(file.size)}). Browser memory limits may apply — keep this tab open while it unpacks locally. Next time, picking "Low" media quality makes it much faster.`;
    }

    currentFile = file;
    return { valid: true, file, warning };
  }

  /**
   * Loads the validated ZIP file into JSZip in browser memory.
   */
  async function loadZipArchive(file, onProgress) {
    if (typeof window.JSZip !== 'function') {
      throw new Error('LIBRARY_MISSING_JSZIP');
    }

    if (typeof onProgress === 'function') {
      onProgress({ percent: 8, message: 'Unpacking your memories...', detail: `Reading ${file.name} locally`, stage: 'Reading archive' });
    }

    let arrayBuffer;
    try {
      arrayBuffer = await file.arrayBuffer();
    } catch {
      throw new Error('FILE_READ_FAILED');
    }

    if (typeof onProgress === 'function') {
      onProgress({ percent: 18, message: 'Unpacking your memories...', detail: 'Opening ZIP directory in memory', stage: 'Extracting index' });
    }

    try {
      const zip = await window.JSZip.loadAsync(arrayBuffer, { checkCRC32: false });
      return zip;
    } catch {
      throw new Error('ZIP_CORRUPTED');
    } finally {
      arrayBuffer = null;
    }
  }

  function registerObjectUrl(url) {
    if (url) activeObjectUrls.add(url);
    return url;
  }

  function revokeObjectUrl(url) {
    if (url && activeObjectUrls.has(url)) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
      activeObjectUrls.delete(url);
    }
  }

  function revokeAllObjectUrls() {
    activeObjectUrls.forEach((url) => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    });
    activeObjectUrls.clear();
  }

  function clearFile() {
    currentFile = null;
    revokeAllObjectUrls();
  }

  function getCurrentFile() {
    return currentFile;
  }

  return {
    formatFileSize,
    validateZipFile,
    loadZipArchive,
    registerObjectUrl,
    revokeObjectUrl,
    revokeAllObjectUrls,
    clearFile,
    getCurrentFile
  };
})();
