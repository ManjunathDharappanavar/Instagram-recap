/* ============================================================
   InstaWrapped 2026 — High-Res Story Card Exporter & Web Share
   Exports clean 1080×1920 (9:16) PNGs with zero UI chrome.
   ============================================================ */

window.InstaWrapped = window.InstaWrapped || {};

window.InstaWrapped.exporter = (() => {
  const TARGET_WIDTH = 1080;
  const EXPORT_BASE_W = 360;
  const EXPORT_BASE_H = 640; // 360 * 3 = 1080, 640 * 3 = 1920 (exact 9:16!)

  /**
   * Downloads a Blob via a temporary anchor element and releases the URL immediately after.
   */
  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore
      }
    }, 1500);
  }

  /**
   * Renders any slide DOM element into a crisp 1080x1920 PNG Blob.
   * Replaces live Chart.js <canvas> nodes in the clone with PNG <img> snapshots
   * so html2canvas never renders blank charts.
   */
  async function renderCardToBlob(slideElement, { blurNames = false } = {}) {
    if (typeof window.html2canvas !== 'function') {
      throw new Error('LIBRARY_MISSING_HTML2CANVAS');
    }

    const sandbox = document.getElementById('exportSandbox');
    if (!sandbox) throw new Error('EXPORT_CONTAINER_MISSING');

    sandbox.innerHTML = '';
    const clone = slideElement.cloneNode(true);
    clone.classList.add('export-mode');
    if (blurNames) clone.classList.add('blur-names');
    clone.style.width = `${EXPORT_BASE_W}px`;
    clone.style.height = `${EXPORT_BASE_H}px`;
    clone.style.borderRadius = '0px';

    // Replace canvas elements inside clone with static data-URL images from the live canvases
    const origCanvases = slideElement.querySelectorAll('canvas');
    const cloneCanvases = clone.querySelectorAll('canvas');
    origCanvases.forEach((origCanvas, idx) => {
      const target = cloneCanvases[idx];
      if (!target) return;
      try {
        const dataUrl = origCanvas.toDataURL('image/png');
        const img = document.createElement('img');
        img.src = dataUrl;
        img.style.width = '100%';
        img.style.height = '100%';
        img.style.objectFit = 'contain';
        img.alt = '';
        target.replaceWith(img);
      } catch {
        // fallback: keep canvas
      }
    });

    // Freeze any animated count-up elements to their final formatted value
    clone.querySelectorAll('[data-final-text]').forEach((el) => {
      el.textContent = el.getAttribute('data-final-text');
    });

    sandbox.appendChild(clone);

    // Wait one frame for layout & images to settle
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    try {
      const canvas = await window.html2canvas(clone, {
        scale: TARGET_WIDTH / EXPORT_BASE_W,
        width: EXPORT_BASE_W,
        height: EXPORT_BASE_H,
        useCORS: false,
        allowTaint: false,
        backgroundColor: '#07070c',
        logging: false
      });

      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob((result) => {
          if (result) resolve(result);
          else reject(new Error('CANVAS_TO_BLOB_FAILED'));
        }, 'image/png', 1.0);
      });

      return blob;
    } finally {
      sandbox.innerHTML = '';
    }
  }

  /**
   * Sanitizes a slide ID into a clean download filename.
   */
  function makeFilename(index, slideId) {
    const num = String(index + 1).padStart(2, '0');
    const safeId = (slideId || 'card').toLowerCase().replace(/[^a-z0-9-]+/g, '-');
    return `InstaWrapped-2026-${num}-${safeId}.png`;
  }

  /**
   * Exports and downloads the currently visible slide.
   */
  async function downloadSingleCard(slideElement, index, slideId, options = {}) {
    const blob = await renderCardToBlob(slideElement, options);
    triggerDownload(blob, makeFilename(index, slideId));
  }

  /**
   * Uses Web Share API when file sharing is supported; otherwise falls back to PNG download.
   */
  async function shareCard(slideElement, index, slideId, options = {}) {
    const blob = await renderCardToBlob(slideElement, options);
    const filename = makeFilename(index, slideId);
    const file = new File([blob], filename, { type: 'image/png' });

    if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
      try {
        await navigator.share({
          title: 'My InstaWrapped 2026',
          text: 'My 2026 Instagram year, unwrapped privately on-device with InstaWrapped 2026!',
          files: [file]
        });
        return { shared: true, fallback: false };
      } catch (err) {
        if (err && err.name === 'AbortError') {
          return { shared: false, cancelled: true };
        }
      }
    }

    // Fallback: download PNG
    triggerDownload(blob, filename);
    return { shared: false, fallback: true };
  }

  /**
   * Iterates over all slides via a renderer callback to capture every card as a PNG Blob.
   */
  async function captureAllCards(slides, renderOffscreenFn, onProgress) {
    const captured = [];
    for (let i = 0; i < slides.length; i++) {
      const slide = slides[i];
      if (typeof onProgress === 'function') {
        onProgress(i + 1, slides.length, slide.id);
      }
      const { element, destroy } = await renderOffscreenFn(slide, i);
      try {
        const blob = await renderCardToBlob(element);
        captured.push({ filename: makeFilename(i, slide.id), blob });
      } finally {
        if (typeof destroy === 'function') destroy();
      }
    }
    return captured;
  }

  async function downloadAllIndividually(slides, renderOffscreenFn, onProgress) {
    const cards = await captureAllCards(slides, renderOffscreenFn, onProgress);
    for (const card of cards) {
      triggerDownload(card.blob, card.filename);
      await new Promise((r) => setTimeout(r, 220));
    }
    return cards.length;
  }

  async function downloadAllAsZip(slides, renderOffscreenFn, onProgress) {
    if (typeof window.JSZip !== 'function') {
      throw new Error('LIBRARY_MISSING_JSZIP');
    }
    const cards = await captureAllCards(slides, renderOffscreenFn, onProgress);
    const zip = new window.JSZip();
    const folder = zip.folder('InstaWrapped-2026');
    for (const card of cards) {
      folder.file(card.filename, card.blob);
    }
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    triggerDownload(zipBlob, 'InstaWrapped-2026-All-Cards.zip');
    return cards.length;
  }

  return {
    renderCardToBlob,
    downloadSingleCard,
    shareCard,
    downloadAllIndividually,
    downloadAllAsZip
  };
})();
