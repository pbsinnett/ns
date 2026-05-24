// ==========================================
// STATE & DOM ELEMENTS
// ==========================================
let settings = {};

const enableToggle = document.getElementById("masterEnableToggle");
const volumeSlider = document.getElementById("masterVolumeSlider");
const volumeReadout = document.getElementById("masterVolumeReadout");
const optionsBtn = document.getElementById("openOptionsBtn");

const formatPercent = (value) => `${Math.round(value * 100)}%`;

// ==========================================
// LOCALIZATION (i18next)
// ==========================================
async function initI18n() {
  try {
    const response = await fetch(chrome.runtime.getURL("translations.json"));
    const resources = await response.json();
    const userLang = navigator.language.split('-')[0]; 

    await i18next.init({
      lng: userLang,
      fallbackLng: 'en',
      resources: resources
    });
  } catch (error) {
    console.error("Failed to load i18next translations:", error);
  }
}

function applyI18n() {
  document.querySelectorAll('[data-i18n]').forEach(el => {
    const rawKey = el.getAttribute('data-i18n');
    if (!rawKey) return;

    if (rawKey.startsWith('[')) {
      const match = rawKey.match(/^\[([^\]]+)\](.*)$/);
      if (match) {
        const attrName = match[1];
        const apiKey = match[2];
        const msg = i18next.t(apiKey);
        if (msg) el.setAttribute(attrName, msg);
      }
    } else {
      const msg = i18next.t(rawKey);
      if (msg) el.textContent = msg;
    }
  });
}

// ==========================================
// SETTINGS SYNC
// ==========================================
async function loadSettings() {
  try {
    const stored = await chrome.storage.local.get("settings");
    settings = stored.settings;
    
    // THE FIX: If the database is completely empty, fetch the blueprint before rendering
    if (!settings || !settings.events) {
      const defaultsResp = await fetch(chrome.runtime.getURL("defaults.json"));
      const defaultSettings = await defaultsResp.json();
      
      // Merge whatever partial data exists with the full default blueprint
      settings = { ...defaultSettings, ...settings };
    }
    
    enableToggle.checked = settings.enabled !== false; 
    
    const currentVol = settings.masterVolume ?? 1;
    volumeSlider.value = Math.round(currentVol * 100);
    volumeReadout.textContent = formatPercent(currentVol);
    
  } catch (err) {
    console.error("Failed to load settings:", err);
  }
}

// ==========================================
// EVENT LISTENERS
// ==========================================

// 1. Master Enable Toggle
enableToggle.addEventListener("change", () => {
  settings.enabled = enableToggle.checked;
  chrome.storage.local.set({ settings }).catch(err => console.error("Save failed:", err));
});

// 2. Volume Slider (Real-time UI Update while dragging)
volumeSlider.addEventListener("input", () => {
  volumeReadout.textContent = `${volumeSlider.value}%`;
});

// 3. Volume Slider (Actual save to database on release)
volumeSlider.addEventListener("change", () => {
  // Convert 0 - 100 back to 0.0 - 1.0 for the audio engine
  settings.masterVolume = parseInt(volumeSlider.value, 10) / 100;
  chrome.storage.local.set({ settings }).catch(err => console.error("Save failed:", err));
});

// 4. Advanced Settings Button
optionsBtn.addEventListener("click", () => {
  chrome.runtime.openOptionsPage();
});

// ==========================================
// INITIALIZATION BOOTSTRAP
// ==========================================
document.addEventListener("DOMContentLoaded", async () => {
  await initI18n();
  applyI18n();
  await loadSettings();
});