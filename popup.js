const CFG_KEY = 'dom_parkur_cfg_v1';
const REC_KEY = 'dom_parkur_records_v1';

let cfg = { character: 'ninja', mode: 'classic', sound: true };
let activeTab = null;

function escapeHtml(s) {
  return String(s || '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function renderControls() {
  document.querySelectorAll('#charGroup .opt-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.char === cfg.character);
  });
  document.querySelectorAll('#modeGroup .opt-btn').forEach((b) => {
    b.classList.toggle('active', b.dataset.mode === cfg.mode);
  });
  document.getElementById('optSound').checked = cfg.sound !== false;
}

async function saveCfg() {
  await chrome.storage.local.set({ [CFG_KEY]: cfg });
}

async function loadRecords() {
  const res = await chrome.storage.local.get(REC_KEY);
  const recs = res[REC_KEY] || {};
  const entries = Object.entries(recs).sort((a, b) => (b[1].score || 0) - (a[1].score || 0)).slice(0, 8);
  const box = document.getElementById('recList');
  if (entries.length === 0) {
    box.innerHTML = '<div class="empty">Henüz tamamlanmış harita yok.</div>';
    return;
  }
  box.innerHTML = entries.map(([host, r]) => `
    <div class="rec-row">
      <span class="rec-host">${escapeHtml(host)}</span>
      <span class="rec-val">⭐ ${r.score} • ${r.time}s</span>
    </div>
  `).join('');
}

document.querySelectorAll('#charGroup .opt-btn').forEach((b) => {
  b.addEventListener('click', async () => {
    cfg.character = b.dataset.char;
    renderControls();
    await saveCfg();
  });
});

document.querySelectorAll('#modeGroup .opt-btn').forEach((b) => {
  b.addEventListener('click', async () => {
    cfg.mode = b.dataset.mode;
    renderControls();
    await saveCfg();
  });
});

document.getElementById('optSound').addEventListener('change', async (e) => {
  cfg.sound = e.target.checked;
  await saveCfg();
});

document.getElementById('btnShortcut').addEventListener('click', () => {
  chrome.tabs.create({ url: 'chrome://extensions/shortcuts' });
});

document.getElementById('btnPlay').addEventListener('click', async () => {
  if (!activeTab?.id) return;
  await saveCfg();
  try {
    await chrome.scripting.executeScript({
      target: { tabId: activeTab.id },
      files: ['game.js']
    });
    window.close();
  } catch (err) {
    const eb = document.getElementById('errBox');
    eb.textContent = 'Bu sayfada oyun başlatılamadı (chrome:// veya korumalı sayfa).';
    eb.style.display = 'block';
  }
});

document.getElementById('btnStop').addEventListener('click', async () => {
  if (!activeTab?.id) return;
  try {
    await chrome.scripting.executeScript({
      target: { tabId: activeTab.id },
      func: () => {
        if (window.__DOM_PARKUR_API__) window.__DOM_PARKUR_API__.destroy();
      }
    });
    window.close();
  } catch (_) {}
});

async function init() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  activeTab = tab || null;

  const res = await chrome.storage.local.get(CFG_KEY);
  if (res[CFG_KEY]) cfg = { ...cfg, ...res[CFG_KEY] };
  renderControls();
  await loadRecords();

  const hostEl = document.getElementById('hostInfo');
  const playBtn = document.getElementById('btnPlay');
  if (activeTab?.url && /^https?:\/\//i.test(activeTab.url)) {
    hostEl.textContent = `Harita: ${new URL(activeTab.url).hostname}`;
    try {
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: activeTab.id },
        func: () => Boolean(window.__DOM_PARKUR_API__)
      });
      if (result) {
        playBtn.textContent = '↻ Parkuru Yeniden Başlat';
        document.getElementById('btnStop').style.display = 'block';
      }
    } catch (_) {}
  } else {
    hostEl.textContent = 'Desteklenmeyen sekme';
    playBtn.disabled = true;
  }
}

init();
