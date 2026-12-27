/* ============================================================
   InstaWrapped 2026 — Main Application Controller
   Coordinates views, landing preview, upload, processing & export.
   Zero personal data is ever saved to localStorage/sessionStorage.
   ============================================================ */

(() => {
  const { fileHandler, instagramParser, analytics, wrapped, exporter } = window.InstaWrapped;

  const VIEWS = ['landing', 'instructions', 'upload', 'processing', 'wrapped'];
  let activeView = 'landing';
  let previewTimer = null;
  let previewIdx = 0;
  let isBusyExport = false;

  // Example cards shown ONLY on the Landing Page preview stack (never in real Wrapped flow)
  const LANDING_PREVIEW_CARDS = [
    {
      bg: 'linear-gradient(155deg, #1b0e3f 0%, #8b5cf6 48%, #ff2e93 100%)',
      tag: 'Sample Preview',
      num: '2,847',
      label: 'Likes given in 2026',
      sub: 'Peak energy hit in August with non-stop double-taps.',
      bars: [28, 36, 48, 42, 60, 72, 68, 100, 64, 52, 44, 58]
    },
    {
      bg: 'linear-gradient(155deg, #082328 0%, #0d4b52 52%, #00b8ff 100%)',
      tag: 'Sample Persona',
      num: '🦋',
      label: 'The Social Butterfly',
      sub: 'Always in the chat, never out of the loop across 2026.',
      bars: [42, 55, 48, 70, 65, 80, 92, 85, 72, 66, 78, 88]
    },
    {
      bg: 'linear-gradient(155deg, #2a0c02 0%, #c83e09 54%, #ffbe0b 100%)',
      tag: 'Sample Peak Day',
      num: 'SAT',
      label: 'August 22, 2026',
      sub: '142 actions in a single unforgettable 24-hour stretch.',
      bars: [22, 30, 50, 38, 44, 62, 74, 100, 56, 48, 36, 42]
    }
  ];

  // Friendly user-facing error map
  const ERROR_MESSAGES = {
    LIBRARY_MISSING_JSZIP: {
      title: 'Archive library unavailable',
      text: 'JSZip failed to load. Check your internet connection once to load the page libraries, then try again.'
    },
    LIBRARY_MISSING_HTML2CANVAS: {
      title: 'Export library unavailable',
      text: 'html2canvas failed to load. Refresh the page with an active connection to enable PNG downloads.'
    },
    FILE_READ_FAILED: {
      title: 'Could not read file',
      text: 'Your browser could not read this ZIP file (it may be locked or too large for available memory).'
    },
    ZIP_CORRUPTED: {
      title: 'Corrupted ZIP archive',
      text: 'This ZIP archive could not be unpacked. Please re-download your Instagram data export and try again.'
    },
    HTML_EXPORT_NOT_SUPPORTED: {
      title: 'HTML export detected',
      text: 'This archive appears to be in HTML format. InstaWrapped needs the JSON format so timestamps and interactions can be parsed accurately.'
    },
    NO_JSON_FILES: {
      title: 'No JSON files found',
      text: 'We did not find any .json files inside this ZIP archive. Make sure you chose JSON format when downloading your Instagram information.'
    },
    UNRECOGNIZED_EXPORT: {
      title: 'Unsupported archive structure',
      text: 'We found JSON files, but none matched Instagram activity categories (posts, stories, likes, comments, followers, or messages).'
    },
    EMPTY_EXPORT_DATA: {
      title: 'Empty Instagram export',
      text: 'The recognized Instagram files in this archive appear to contain no recorded activity yet.'
    }
  };

  function showToast(message, type = 'info', duration = 3200) {
    const region = document.getElementById('toastRegion');
    if (!region) return;
    const toast = document.createElement('div');
    toast.className = `toast ${type}`;
    toast.textContent = message;
    region.appendChild(toast);
    setTimeout(() => {
      toast.style.opacity = '0';
      toast.style.transition = 'opacity 0.25s ease';
      setTimeout(() => toast.remove(), 260);
    }, duration);
  }

  function showView(name) {
    if (!VIEWS.includes(name)) return;
    activeView = name;
    const header = document.getElementById('siteHeader');

    VIEWS.forEach((v) => {
      const el = document.getElementById(`view-${v}`);
      if (!el) return;
      const isTarget = v === name;
      el.hidden = !isTarget;
      el.classList.toggle('active', isTarget);
    });

    const isWrapped = name === 'wrapped';
    document.body.classList.toggle('in-wrapped', isWrapped);
    if (header) header.hidden = isWrapped;

    window.scrollTo({ top: 0, behavior: 'auto' });

    if (name === 'landing') startPreviewRotation();
    else stopPreviewRotation();
  }

  /* ==================== LANDING PREVIEW DECK ==================== */
  function renderPreviewCard(idx) {
    const front = document.getElementById('previewFront');
    const dotsWrap = document.getElementById('previewDots');
    if (!front) return;

    const card = LANDING_PREVIEW_CARDS[idx];
    front.style.background = card.bg;
    front.classList.remove('swap');
    void front.offsetWidth;
    front.classList.add('swap');

    front.innerHTML = `
      <span class="preview-card-tag">${card.tag}</span>
      <div class="preview-card-hero">
        <span class="preview-card-num">${card.num}</span>
        <div class="preview-card-label">${card.label}</div>
        <p class="preview-card-sub">${card.sub}</p>
        <div class="preview-bars" aria-hidden="true">
          ${card.bars.map((h) => `<span class="${h === 100 ? 'peak' : ''}" style="height:${h}%"></span>`).join('')}
        </div>
      </div>
      <div class="preview-card-foot">
        <span>InstaWrapped 2026</span>
        <span>Example</span>
      </div>
    `;

    if (dotsWrap) {
      dotsWrap.innerHTML = LANDING_PREVIEW_CARDS.map((_, i) => `
        <button type="button" class="preview-dot ${i === idx ? 'active' : ''}" role="tab" aria-selected="${i === idx}" aria-label="Show sample card ${i + 1}" data-preview-idx="${i}"></button>
      `).join('');
      dotsWrap.querySelectorAll('[data-preview-idx]').forEach((dot) => {
        dot.addEventListener('click', () => {
          previewIdx = Number(dot.getAttribute('data-preview-idx'));
          renderPreviewCard(previewIdx);
          restartPreviewRotation();
        });
      });
    }
  }

  function startPreviewRotation() {
    if (previewTimer) return;
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    previewTimer = setInterval(() => {
      previewIdx = (previewIdx + 1) % LANDING_PREVIEW_CARDS.length;
      renderPreviewCard(previewIdx);
    }, 3800);
  }

  function stopPreviewRotation() {
    if (previewTimer) {
      clearInterval(previewTimer);
      previewTimer = null;
    }
  }

  function restartPreviewRotation() {
    stopPreviewRotation();
    startPreviewRotation();
  }

  /* ==================== UPLOAD SCREEN ==================== */
  function setUploadError(title, text) {
    const box = document.getElementById('uploadError');
    const tEl = document.getElementById('uploadErrorTitle');
    const pEl = document.getElementById('uploadErrorText');
    if (!box) return;
    if (!text) {
      box.hidden = true;
      return;
    }
    tEl.textContent = title || 'Something went wrong';
    pEl.textContent = text;
    box.hidden = false;
  }

  function setUploadWarning(text) {
    const box = document.getElementById('uploadWarning');
    const pEl = document.getElementById('uploadWarningText');
    if (!box) return;
    if (!text) {
      box.hidden = true;
      return;
    }
    pEl.textContent = text;
    box.hidden = false;
  }

  function resetUploadUI() {
    fileHandler.clearFile();
    const input = document.getElementById('fileInput');
    if (input) input.value = '';
    const empty = document.getElementById('dropzoneEmpty');
    const sel = document.getElementById('dropzoneSelected');
    const dz = document.getElementById('dropzone');
    const btn = document.getElementById('startUnwrapBtn');
    if (empty) empty.hidden = false;
    if (sel) sel.hidden = true;
    if (dz) dz.classList.remove('has-file', 'drag-over');
    if (btn) btn.disabled = true;
    setUploadError(null, null);
    setUploadWarning(null);
  }

  async function handleFileSelection(file) {
    setUploadError(null, null);
    setUploadWarning(null);

    const result = await fileHandler.validateZipFile(file);
    if (!result.valid) {
      resetUploadUI();
      setUploadError(result.errorTitle, result.errorMessage);
      return;
    }

    const empty = document.getElementById('dropzoneEmpty');
    const sel = document.getElementById('dropzoneSelected');
    const dz = document.getElementById('dropzone');
    const nameEl = document.getElementById('selectedFileName');
    const sizeEl = document.getElementById('selectedFileSize');
    const btn = document.getElementById('startUnwrapBtn');

    if (nameEl) nameEl.textContent = file.name;
    if (sizeEl) sizeEl.textContent = fileHandler.formatFileSize(file.size);
    if (empty) empty.hidden = true;
    if (sel) sel.hidden = false;
    if (dz) dz.classList.add('has-file');
    if (btn) btn.disabled = false;
    if (result.warning) setUploadWarning(result.warning);
  }

  /* ==================== PROCESSING PIPELINE ==================== */
  function updateProcessingUI({ percent, message, detail, stage }) {
    const bar = document.getElementById('processingBarFill');
    const pBar = document.getElementById('processingProgressBar');
    const pct = document.getElementById('processingPercent');
    const msg = document.getElementById('processingMessage');
    const det = document.getElementById('processingDetail');
    const stg = document.getElementById('processingStageLabel');

    const clamped = Math.max(0, Math.min(100, Math.round(percent || 0)));
    if (bar) bar.style.width = `${clamped}%`;
    if (pBar) pBar.setAttribute('aria-valuenow', String(clamped));
    if (pct) pct.textContent = `${clamped}%`;
    if (msg && message) msg.textContent = message;
    if (det && detail) det.textContent = detail;
    if (stg && stage) stg.textContent = stage;
  }

  async function runProcessing() {
    const file = fileHandler.getCurrentFile();
    if (!file) {
      showToast('Please select a valid ZIP file first.', 'error');
      return;
    }

    showView('processing');
    updateProcessingUI({
      percent: 4,
      message: 'Unpacking your memories...',
      detail: 'Preparing local browser sandbox',
      stage: 'Starting'
    });

    try {
      const zip = await fileHandler.loadZipArchive(file, updateProcessingUI);
      const parsed = await instagramParser.parseInstagramZip(zip, {
        year: 2026,
        onProgress: updateProcessingUI
      });

      updateProcessingUI({
        percent: 94,
        message: 'Putting your 2026 together...',
        detail: 'Calculating your personalized stats',
        stage: 'Analyzing'
      });

      const stats = analytics.analyzeInstagramData(parsed, 2026);

      updateProcessingUI({
        percent: 100,
        message: 'Ready!',
        detail: 'Opening your 2026 story',
        stage: 'Complete'
      });

      // Short visual handoff so the 100% bar feels crisp
      await new Promise((r) => setTimeout(r, 220));
      wrapped.mount(stats);
      showView('wrapped');
    } catch (err) {
      const code = err && err.message;
      const mapped = ERROR_MESSAGES[code] || {
        title: 'Could not generate your Wrapped',
        text: 'Something unexpected happened while reading this archive. Make sure it is an unmodified Instagram JSON export ZIP and try again.'
      };
      showView('upload');
      setUploadError(mapped.title, mapped.text);
    }
  }

  /* ==================== RESET & CLEAR ALL DATA ==================== */
  function clearAllDataAndExit() {
    wrapped.clear();
    resetUploadUI();
    closeCoverageModal();
    showView('landing');
    showToast('All local data cleared from browser memory.', 'success');
  }

  /* ==================== COVERAGE MODAL ==================== */
  function openCoverageModal() {
    const modal = document.getElementById('coverageModal');
    if (modal) modal.hidden = false;
  }

  function closeCoverageModal() {
    const modal = document.getElementById('coverageModal');
    if (modal) modal.hidden = true;
  }

  /* ==================== EXPORT ACTIONS ==================== */
  function setExportButtonsBusy(busy) {
    isBusyExport = busy;
    ['downloadCardBtn', 'shareCardBtn', 'downloadAllBtn', 'downloadZipBtn'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.disabled = busy;
    });
  }

  async function handleSaveCard() {
    if (isBusyExport) return;
    const el = wrapped.getActiveSlideElement();
    const { index, slide, blurNames } = wrapped.getActiveSlideInfo();
    if (!el || !slide) return;
    setExportButtonsBusy(true);
    try {
      await exporter.downloadSingleCard(el, index, slide.id, { blurNames });
      showToast('Card saved at 1080×1920 (Story HD)!', 'success');
    } catch {
      showToast('Export failed. Try refreshing and saving again.', 'error');
    } finally {
      setExportButtonsBusy(false);
    }
  }

  async function handleShareCard() {
    if (isBusyExport) return;
    const el = wrapped.getActiveSlideElement();
    const { index, slide, blurNames } = wrapped.getActiveSlideInfo();
    if (!el || !slide) return;
    setExportButtonsBusy(true);
    try {
      const res = await exporter.shareCard(el, index, slide.id, { blurNames });
      if (res.shared) showToast('Shared successfully!', 'success');
      else if (res.fallback) showToast('Direct share unavailable — PNG downloaded instead!', 'info');
    } catch {
      showToast('Could not share card right now.', 'error');
    } finally {
      setExportButtonsBusy(false);
    }
  }

  async function handleDownloadAll() {
    if (isBusyExport) return;
    const slides = wrapped.getSlides();
    if (slides.length === 0) return;
    setExportButtonsBusy(true);
    showToast(`Rendering ${slides.length} cards...`, 'info', 2500);
    try {
      const count = await exporter.downloadAllIndividually(slides, wrapped.renderSlideForExport);
      showToast(`Saved all ${count} cards!`, 'success');
    } catch {
      showToast('Could not export all cards. Try saving them individually.', 'error');
    } finally {
      setExportButtonsBusy(false);
    }
  }

  async function handleDownloadZip() {
    if (isBusyExport) return;
    const slides = wrapped.getSlides();
    if (slides.length === 0) return;
    setExportButtonsBusy(true);
    showToast(`Bundling ${slides.length} cards into ZIP...`, 'info', 2500);
    try {
      const count = await exporter.downloadAllAsZip(slides, wrapped.renderSlideForExport);
      showToast(`Downloaded ${count} cards in one ZIP!`, 'success');
    } catch {
      showToast('ZIP export failed. Try downloading individual cards.', 'error');
    } finally {
      setExportButtonsBusy(false);
    }
  }

  /* ==================== EVENT WIRING ==================== */
  function init() {
    renderPreviewCard(0);
    startPreviewRotation();

    // Navigation buttons
    document.querySelectorAll('[data-nav]').forEach((btn) => {
      btn.addEventListener('click', () => {
        showView(btn.getAttribute('data-nav'));
      });
    });

    const brandHome = document.getElementById('brandHome');
    if (brandHome) {
      brandHome.addEventListener('click', (e) => {
        e.preventDefault();
        showView('landing');
      });
    }

    // Upload interactions
    const dropzone = document.getElementById('dropzone');
    const fileInput = document.getElementById('fileInput');
    const browseBtn = document.getElementById('browseBtn');
    const removeFileBtn = document.getElementById('removeFileBtn');
    const startUnwrapBtn = document.getElementById('startUnwrapBtn');

    if (browseBtn && fileInput) {
      browseBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        fileInput.click();
      });
    }

    if (dropzone && fileInput) {
      dropzone.addEventListener('click', () => {
        if (!dropzone.classList.contains('has-file')) fileInput.click();
      });
      dropzone.addEventListener('keydown', (e) => {
        if ((e.key === 'Enter' || e.key === ' ') && !dropzone.classList.contains('has-file')) {
          e.preventDefault();
          fileInput.click();
        }
      });

      ['dragenter', 'dragover'].forEach((evt) => {
        dropzone.addEventListener(evt, (e) => {
          e.preventDefault();
          e.stopPropagation();
          dropzone.classList.add('drag-over');
        });
      });

      ['dragleave', 'drop'].forEach((evt) => {
        dropzone.addEventListener(evt, (e) => {
          e.preventDefault();
          e.stopPropagation();
          dropzone.classList.remove('drag-over');
        });
      });

      dropzone.addEventListener('drop', (e) => {
        const droppedFile = e.dataTransfer?.files?.[0];
        if (droppedFile) handleFileSelection(droppedFile);
      });

      fileInput.addEventListener('change', () => {
        const chosen = fileInput.files?.[0];
        if (chosen) handleFileSelection(chosen);
      });
    }

    if (removeFileBtn) {
      removeFileBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        resetUploadUI();
      });
    }

    if (startUnwrapBtn) {
      startUnwrapBtn.addEventListener('click', runProcessing);
    }

    // Wrapped controls
    document.getElementById('prevSlideBtn')?.addEventListener('click', wrapped.prev);
    document.getElementById('nextSlideBtn')?.addEventListener('click', wrapped.next);
    document.getElementById('tapPrev')?.addEventListener('click', wrapped.prev);
    document.getElementById('tapNext')?.addEventListener('click', wrapped.next);
    document.getElementById('restartBtn')?.addEventListener('click', wrapped.restart);
    document.getElementById('wrappedExitBtn')?.addEventListener('click', clearAllDataAndExit);
    document.getElementById('toggleNamesBtn')?.addEventListener('click', () => {
      const blurred = wrapped.toggleBlurNames();
      showToast(blurred ? 'Account names blurred for safe sharing.' : 'Account names visible.', 'info', 1800);
    });
    document.getElementById('openCoverageBtn')?.addEventListener('click', openCoverageModal);
    document.getElementById('closeCoverageBtn')?.addEventListener('click', closeCoverageModal);
    document.getElementById('coverageModal')?.addEventListener('click', (e) => {
      if (e.target.id === 'coverageModal') closeCoverageModal();
    });

    // Export buttons
    document.getElementById('downloadCardBtn')?.addEventListener('click', handleSaveCard);
    document.getElementById('shareCardBtn')?.addEventListener('click', handleShareCard);
    document.getElementById('downloadAllBtn')?.addEventListener('click', handleDownloadAll);
    document.getElementById('downloadZipBtn')?.addEventListener('click', handleDownloadZip);

    // Keyboard navigation
    document.addEventListener('keydown', (e) => {
      const modal = document.getElementById('coverageModal');
      if (e.key === 'Escape' && modal && !modal.hidden) {
        closeCoverageModal();
        return;
      }
      if (activeView !== 'wrapped') return;
      if (e.key === 'ArrowRight' || e.key === ' ') {
        e.preventDefault();
        wrapped.next();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        wrapped.prev();
      }
    });

    // Release temporary URLs if page unloads
    window.addEventListener('beforeunload', () => {
      fileHandler.revokeAllObjectUrls();
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
