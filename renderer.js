/**
 * StoryCut Manager — Renderer Process
 * Handles all UI interactions and communicates with main process via IPC
 */

// ─── State ─────────────────────────────────────────────────────
const state = {
  renamer: {
    folderPath: null,
    textFilePath: null,
    isProcessing: false
  },
  merger: {
    mainFolder: null,
    promptFile: null,
    isProcessing: false,
    isMerging: false
  }
};

// ─── DOM Ready ─────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  initWindowControls();
  initNavigation();
  initRenamer();
  initMerger();
  checkFfmpeg();
});

// ═══════════════════════════════════════════════════════════════
// WINDOW CONTROLS
// ═══════════════════════════════════════════════════════════════
function initWindowControls() {
  document.getElementById('btnMinimize').addEventListener('click', () => window.api.minimize());
  document.getElementById('btnMaximize').addEventListener('click', () => window.api.maximize());
  document.getElementById('btnClose').addEventListener('click', () => window.api.close());
}

// ═══════════════════════════════════════════════════════════════
// NAVIGATION
// ═══════════════════════════════════════════════════════════════
function initNavigation() {
  const tabs = document.querySelectorAll('.nav-tab');
  const sections = document.querySelectorAll('.section');

  tabs.forEach(tab => {
    tab.addEventListener('click', () => {
      const target = tab.dataset.section;

      tabs.forEach(t => t.classList.remove('active'));
      tab.classList.add('active');

      sections.forEach(s => {
        s.classList.remove('active');
        if (s.id === `section${capitalize(target)}`) {
          s.classList.add('active');
        }
      });
    });
  });
}

function capitalize(str) {
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// ═══════════════════════════════════════════════════════════════
// FFMPEG CHECK
// ═══════════════════════════════════════════════════════════════
async function checkFfmpeg() {
  const hasFFmpeg = await window.api.checkFfmpeg();
  const warning = document.getElementById('ffmpegWarning');
  if (!hasFFmpeg) {
    warning.classList.remove('hidden');
  }
}

// ═══════════════════════════════════════════════════════════════
// SECTION 1: VIDEO RENAMER
// ═══════════════════════════════════════════════════════════════
function initRenamer() {
  const btnSelectFolder = document.getElementById('btnSelectRenamerFolder');
  const btnSelectText = document.getElementById('btnSelectRenamerText');
  const btnPreview = document.getElementById('btnRenamerPreview');
  const btnExecute = document.getElementById('btnRenamerExecute');

  btnSelectFolder.addEventListener('click', async () => {
    const path = await window.api.selectFolder();
    if (path) {
      state.renamer.folderPath = path;
      const pathEl = document.getElementById('renamerFolderPath');
      pathEl.textContent = truncatePath(path);
      pathEl.title = path;
      pathEl.classList.add('has-path');
      document.getElementById('renamerFolderCard').classList.add('selected');
      updateRenamerButtons();
    }
  });

  btnSelectText.addEventListener('click', async () => {
    const path = await window.api.selectTextFile();
    if (path) {
      state.renamer.textFilePath = path;
      const pathEl = document.getElementById('renamerTextPath');
      pathEl.textContent = truncatePath(path);
      pathEl.title = path;
      pathEl.classList.add('has-path');
      document.getElementById('renamerTextCard').classList.add('selected');
      updateRenamerButtons();
    }
  });

  btnPreview.addEventListener('click', handleRenamerPreview);
  btnExecute.addEventListener('click', handleRenamerExecute);

  // Listen for progress updates
  window.api.onRenamerProgress((data) => {
    updateRenamerProgress(data);
  });
}

function updateRenamerButtons() {
  const hasInputs = state.renamer.folderPath && state.renamer.textFilePath;
  document.getElementById('btnRenamerPreview').disabled = !hasInputs || state.renamer.isProcessing;
  document.getElementById('btnRenamerExecute').disabled = !hasInputs || state.renamer.isProcessing;
}

async function handleRenamerPreview() {
  if (!state.renamer.folderPath || !state.renamer.textFilePath) return;

  hideElement('renamerStatus');
  showElement('renamerResults');

  const result = await window.api.renamerPreview({
    folderPath: state.renamer.folderPath,
    textFilePath: state.renamer.textFilePath
  });

  if (!result.success) {
    showRenamerStatus('error', 'Preview Failed', result.error);
    hideElement('renamerResults');
    return;
  }

  renderRenamerPreview(result);
}

function renderRenamerPreview(data) {
  const tbody = document.getElementById('renamerTableBody');
  const countEl = document.getElementById('renamerCount');

  tbody.innerHTML = '';
  countEl.textContent = `${data.mappings.length} files`;

  data.mappings.forEach((mapping, index) => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td style="color: var(--text-tertiary); width: 40px; font-weight: 600;">${index + 1}</td>
      <td><span class="filename-old">${escapeHtml(mapping.original)}</span></td>
      <td class="arrow-cell">→</td>
      <td><span class="filename-new">${escapeHtml(mapping.newName)}</span></td>
    `;
    tbody.appendChild(tr);
  });

  // Show warnings for unmatched items
  if (data.unmatchedVideos.length > 0 || data.unmatchedTitles.length > 0) {
    let msg = '';
    if (data.unmatchedVideos.length > 0) {
      msg += `${data.unmatchedVideos.length} video(s) without titles. `;
    }
    if (data.unmatchedTitles.length > 0) {
      msg += `${data.unmatchedTitles.length} unused title(s).`;
    }
    showRenamerStatus('warning', 'Partial Match', msg);
  }

  showElement('renamerResults');
}

async function handleRenamerExecute() {
  if (!state.renamer.folderPath || !state.renamer.textFilePath) return;
  if (state.renamer.isProcessing) return;

  state.renamer.isProcessing = true;
  updateRenamerButtons();
  hideElement('renamerStatus');
  showElement('renamerProgress');

  const cleanFolder = document.getElementById('renamerCleanToggle').checked;

  const result = await window.api.renamerExecute({
    folderPath: state.renamer.folderPath,
    textFilePath: state.renamer.textFilePath,
    cleanFolder
  });

  state.renamer.isProcessing = false;
  updateRenamerButtons();
  hideElement('renamerProgress');

  if (result.success) {
    let msg = `Successfully renamed ${result.renamed} video(s).`;
    if (result.cleaned && result.cleaned.length > 0) {
      msg += ` Cleaned ${result.cleaned.length} item(s).`;
    }
    if (result.errors && result.errors.length > 0) {
      msg += ` ${result.errors.length} error(s) occurred.`;
    }
    showRenamerStatus(
      result.errors && result.errors.length > 0 ? 'warning' : 'success',
      result.errors && result.errors.length > 0 ? 'Completed with Warnings' : 'Rename Complete!',
      msg
    );
  } else {
    showRenamerStatus('error', 'Rename Failed', result.error || 'An unknown error occurred.');
  }

  // Reset preview
  hideElement('renamerResults');
}

function updateRenamerProgress(data) {
  const bar = document.getElementById('renamerProgressBar');
  const label = document.getElementById('renamerProgressLabel');
  const percent = document.getElementById('renamerProgressPercent');
  const detail = document.getElementById('renamerProgressDetail');

  bar.style.width = `${data.percent}%`;
  percent.textContent = `${data.percent}%`;
  label.textContent = data.phase === 'cleaning' ? 'Cleaning folder...' : `Renaming ${data.current} of ${data.total}`;
  detail.textContent = data.file || '';
}

function showRenamerStatus(type, title, message) {
  const section = document.getElementById('renamerStatus');
  const card = document.getElementById('renamerStatusCard');
  const iconEl = document.getElementById('renamerStatusIcon');
  const titleEl = document.getElementById('renamerStatusTitle');
  const msgEl = document.getElementById('renamerStatusMessage');

  card.className = `status-card ${type}`;
  iconEl.textContent = getStatusIcon(type);
  titleEl.textContent = title;
  msgEl.textContent = message;
  showElement('renamerStatus');
}

// ═══════════════════════════════════════════════════════════════
// SECTION 2: PROMPT FOLDER MERGER
// ═══════════════════════════════════════════════════════════════
function initMerger() {
  document.getElementById('btnSelectMergerFolder').addEventListener('click', async () => {
    const path = await window.api.selectFolder();
    if (path) {
      state.merger.mainFolder = path;
      const pathEl = document.getElementById('mergerFolderPath');
      pathEl.textContent = truncatePath(path);
      pathEl.title = path;
      pathEl.classList.add('has-path');
      document.getElementById('mergerFolderCard').classList.add('selected');
      updateMergerButtons();
    }
  });

  document.getElementById('btnSelectMergerText').addEventListener('click', async () => {
    const path = await window.api.selectTextFile();
    if (path) {
      state.merger.promptFile = path;
      const pathEl = document.getElementById('mergerTextPath');
      pathEl.textContent = truncatePath(path);
      pathEl.title = path;
      pathEl.classList.add('has-path');
      document.getElementById('mergerTextCard').classList.add('selected');
      updateMergerButtons();
    }
  });

  document.getElementById('btnMergerScan').addEventListener('click', handleMergerScan);
  document.getElementById('btnMergerPreview').addEventListener('click', handleMergerPreview);
  document.getElementById('btnMergerStart').addEventListener('click', handleMergerStart);
  document.getElementById('btnMergerStop').addEventListener('click', handleMergerStop);

  document.getElementById('btnMergerOpenFolder').addEventListener('click', () => {
    if (state.merger.mainFolder) {
      window.api.openFolder(state.merger.mainFolder);
    }
  });

  document.getElementById('btnMergerExportLog').addEventListener('click', async () => {
    await window.api.exportLog({ section: 'merger' });
  });

  document.getElementById('btnClearLog').addEventListener('click', () => {
    document.getElementById('mergerLogContent').innerHTML = '';
  });

  // Listen for progress updates
  window.api.onMergerProgress((data) => {
    updateMergerProgress(data);
  });
}

function updateMergerButtons() {
  const hasInputs = state.merger.mainFolder && state.merger.promptFile;
  const notProcessing = !state.merger.isProcessing;

  document.getElementById('btnMergerScan').disabled = !hasInputs || !notProcessing;
  document.getElementById('btnMergerPreview').disabled = !hasInputs || !notProcessing;
  document.getElementById('btnMergerStart').disabled = !hasInputs || !notProcessing;
}

async function handleMergerScan() {
  if (!state.merger.mainFolder || !state.merger.promptFile) return;

  hideElement('mergerStatus');
  const result = await window.api.mergerScan({
    mainFolder: state.merger.mainFolder,
    promptFile: state.merger.promptFile
  });

  if (!result.success) {
    showMergerStatus('error', 'Scan Failed', result.error);
    return;
  }

  renderMergerResults(result.matches, false);
  showElement('mergerQuickActions');

  const msg = `Found ${result.matches.length} matching stories out of ${result.totalFolders} folders. ${result.unmatched.length} unmatched.`;
  showMergerStatus('info', 'Scan Complete', msg);
}

async function handleMergerPreview() {
  if (!state.merger.mainFolder || !state.merger.promptFile) return;

  hideElement('mergerStatus');
  const result = await window.api.mergerPreview({
    mainFolder: state.merger.mainFolder,
    promptFile: state.merger.promptFile
  });

  if (!result.success) {
    showMergerStatus('error', 'Preview Failed', result.error);
    return;
  }

  renderMergerResults(result.previews, true);
  showElement('mergerQuickActions');

  if (result.previews.length === 0) {
    showMergerStatus('warning', 'No Matches', 'No matching stories found. Check your folder and prompt file.');
  } else {
    showMergerStatus('info', 'Preview Ready', `${result.previews.length} stories ready for merging.`);
  }
}

function renderMergerResults(items, showOutput) {
  const tbody = document.getElementById('mergerTableBody');
  const countEl = document.getElementById('mergerCount');

  tbody.innerHTML = '';
  countEl.textContent = `${items.length} stories`;

  items.forEach(item => {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td style="font-weight: 700; color: var(--accent-teal);">${item.storyNumber}</td>
      <td><span class="filename-old">${escapeHtml(item.folderName)}</span></td>
      <td style="font-weight: 600;">${escapeHtml(item.title)}</td>
      <td><span class="prompt-badge">${item.promptCount || item.prompts?.length || 0}</span></td>
      <td>${showOutput && item.outputName ? `<span class="filename-new">${escapeHtml(item.outputName)}</span>` : '—'}</td>
    `;
    tbody.appendChild(tr);
  });

  showElement('mergerResults');
}

async function handleMergerStart() {
  if (!state.merger.mainFolder || !state.merger.promptFile) return;
  if (state.merger.isMerging) return;

  state.merger.isMerging = true;
  state.merger.isProcessing = true;
  updateMergerButtons();

  hideElement('mergerStatus');
  showElement('mergerProgress');
  showElement('mergerLiveLog');
  document.getElementById('btnMergerStop').classList.remove('hidden');
  document.getElementById('btnMergerStart').classList.add('hidden');

  addLogEntry('Starting merge process...', 'info');

  const result = await window.api.mergerStart({
    mainFolder: state.merger.mainFolder,
    promptFile: state.merger.promptFile
  });

  state.merger.isMerging = false;
  state.merger.isProcessing = false;
  updateMergerButtons();

  document.getElementById('btnMergerStop').classList.add('hidden');
  document.getElementById('btnMergerStart').classList.remove('hidden');
  showElement('mergerQuickActions');

  if (result.success) {
    if (result.aborted) {
      showMergerStatus('warning', 'Merge Stopped', `Stopped by user. ${result.completed || 0} stories were processed.`);
      addLogEntry('Merge stopped by user.', 'warn');
    } else {
      const merged = result.merged?.length || 0;
      const errors = result.errors?.length || 0;
      const skipped = result.skipped?.length || 0;
      let msg = `Successfully merged ${merged} video(s).`;
      if (errors > 0) msg += ` ${errors} error(s).`;
      if (skipped > 0) msg += ` ${skipped} skipped.`;

      showMergerStatus(
        errors > 0 ? 'warning' : 'success',
        errors > 0 ? 'Completed with Warnings' : 'Merge Complete!',
        msg
      );

      addLogEntry(`Merge complete: ${merged} merged, ${errors} errors, ${skipped} skipped.`, errors > 0 ? 'warn' : 'success');

      // Log details
      if (result.merged) {
        result.merged.forEach(m => {
          addLogEntry(`✓ Story ${m.storyNumber}: ${m.title} → ${m.outputFile} (${m.clipCount} clips)`, 'success');
        });
      }
      if (result.errors) {
        result.errors.forEach(e => {
          addLogEntry(`✗ Story ${e.storyNumber}: ${e.title} — ${e.error}`, 'error');
        });
      }
    }
  } else {
    showMergerStatus('error', 'Merge Failed', result.error || 'An unknown error occurred.');
    addLogEntry(`Merge failed: ${result.error}`, 'error');
  }

  // Complete progress
  const bar = document.getElementById('mergerProgressBar');
  const percent = document.getElementById('mergerProgressPercent');
  bar.style.width = '100%';
  percent.textContent = '100%';
}

async function handleMergerStop() {
  const result = await window.api.mergerStop();
  if (result.success) {
    addLogEntry('Stop signal sent. Waiting for current task to complete...', 'warn');
  }
}

function updateMergerProgress(data) {
  const bar = document.getElementById('mergerProgressBar');
  const label = document.getElementById('mergerProgressLabel');
  const percent = document.getElementById('mergerProgressPercent');
  const detail = document.getElementById('mergerProgressDetail');

  bar.style.width = `${data.percent}%`;
  percent.textContent = `${data.percent}%`;
  label.textContent = data.status || `Processing ${data.current} of ${data.total}`;
  detail.textContent = data.title ? `Story ${data.story}: ${data.title}` : '';

  // Add log entry
  if (data.status) {
    addLogEntry(data.status, 'info');
  }
}

function showMergerStatus(type, title, message) {
  const section = document.getElementById('mergerStatus');
  const card = document.getElementById('mergerStatusCard');
  const iconEl = document.getElementById('mergerStatusIcon');
  const titleEl = document.getElementById('mergerStatusTitle');
  const msgEl = document.getElementById('mergerStatusMessage');

  card.className = `status-card ${type}`;
  iconEl.textContent = getStatusIcon(type);
  titleEl.textContent = title;
  msgEl.textContent = message;
  showElement('mergerStatus');
}

function addLogEntry(text, type = 'info') {
  const container = document.getElementById('mergerLogContent');
  const entry = document.createElement('div');
  entry.className = `log-entry log-${type}`;

  const time = new Date().toLocaleTimeString('en-US', { hour12: false });
  entry.textContent = `[${time}] ${text}`;

  container.appendChild(entry);
  container.scrollTop = container.scrollHeight;
}

// ═══════════════════════════════════════════════════════════════
// UTILITIES
// ═══════════════════════════════════════════════════════════════

function showElement(id) {
  document.getElementById(id).classList.remove('hidden');
}

function hideElement(id) {
  document.getElementById(id).classList.add('hidden');
}

function truncatePath(fullPath) {
  const parts = fullPath.split(/[/\\]/);
  if (parts.length <= 3) return fullPath;
  return `.../${parts.slice(-2).join('/')}`;
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function getStatusIcon(type) {
  switch (type) {
    case 'success': return '✓';
    case 'error': return '✗';
    case 'warning': return '⚠';
    case 'info': return 'ℹ';
    default: return '•';
  }
}
