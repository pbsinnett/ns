// === Constants and Globals ===
const DEFAULTS_URL = chrome.runtime.getURL("defaults.json");
const activeDownloadTrackers = new Map();
let settings = null;
let offscreenReady = false;

// ==========================================
// UTILITY FUNCTIONS
// ==========================================

// Ensure the offscreen audio document exists with zero-lag fast paths
async function ensureOffscreenDoc() {
  if (offscreenReady && !(await chrome.offscreen.hasDocument())) {
    offscreenReady = false;
  }
  
  if (offscreenReady) return;

  try {
    await chrome.offscreen.createDocument({
      url: "offscreen.html",
      reasons: ["AUDIO_PLAYBACK"],
      justification: "Audio Playback Engine"
    });
    offscreenReady = true;
    
    // Give offscreen.html 50ms to parse the DOM and attach listeners
    await new Promise(res => setTimeout(res, 50));
    
  } catch (err) {
    if (err.message.includes("Only a single offscreen document")) {
      offscreenReady = true;
    } else {
      console.warn("⚠️ Offscreen failed:", err.message);
    }
  }
}

// Load settings from storage
async function loadSettingsFromStorage() {
  const data = await chrome.storage.local.get("settings");
  settings = data.settings;
}

// Handle an event and play it via the correct browser-supported pipeline
async function handleEvent(eventKey) {
  // 1. LAZY WAKE-UP HYDRATION:
  // If Firefox just woke up, memory is blank. Fetch settings immediately!
  if (!settings) {
    await loadSettingsFromStorage();
  }

  // 2. Safety fallback
  if (!settings) return;

  // 3. THE MASTER KILL SWITCH
  if (settings.enabled === false) return;

  const config = settings.events?.[eventKey];
  if (!config?.enabled || !config.file) return;

  const finalVolume = (settings.masterVolume ?? 1) * (config.volume ?? 1);

  // PIPELINE 1: Chrome & Edge (Manifest V3 Offscreen Document API)
  if (typeof chrome.offscreen !== "undefined") {
    await ensureOffscreenDoc();

    try {
      chrome.runtime.sendMessage({ 
        action: "play",
        file: config.file,
        volume: finalVolume
      }).catch(err => {
        if (!err.message.includes("Receiving end does not exist")) {
          console.warn("Event send failed:", err.message);
        }
      });
    } catch (err) {
      console.warn("Event send failed:", err.message);
    }
  } 
  // PIPELINE 2: Firefox
  else {
    try {
      playSound(config.file, finalVolume);
    } catch (err) {
      console.warn("Firefox Web Audio playback failed:", err.message);
    }
  }
}

// ==========================================
// INITIALIZATION & LIFECYCLE
// ==========================================

async function initialize() {
  await loadSettingsFromStorage();
  await ensureOffscreenDoc();
  setInterval(ensureOffscreenDoc, 20000);
  
  console.log("Extension initialized successfully.");
}

async function setupOnInstall() {
  console.log("Running setup on install/update...");
  const stored = await chrome.storage.local.get("settings");
  const response = await fetch(DEFAULTS_URL);
  const defaults = await response.json();

  if (!stored.settings) {
    await chrome.storage.local.set({ settings: defaults });
  } else {
    const merged = { ...defaults, ...stored.settings };
    merged.events = { ...defaults.events };
    
    for (const key in defaults.events) {
      if (stored.settings.events?.[key]) {
        merged.events[key] = { ...defaults.events[key], ...stored.settings.events[key] };
      }
    }
    await chrome.storage.local.set({ settings: merged });
  }
}

// Single Install/Update Hook
chrome.runtime.onInstalled.addListener(async (details) => {
  await setupOnInstall();

  const installUrl = "https://pbsinnett.github.io/ns#navigation-sounds";
  const changelogUrl = "https://pbsinnett.github.io/ns#whats-new";
  let targetUrl = "";

  if (details.reason === chrome.runtime.OnInstalledReason.INSTALL) {
    targetUrl = installUrl;
  } else if (details.reason === chrome.runtime.OnInstalledReason.UPDATE) {
    targetUrl = changelogUrl;
  }

  if (targetUrl) {
    setTimeout(() => {
      chrome.tabs.create({ url: targetUrl });
    }, 150);
  }
});

initialize();

// ==========================================
// EVENT LISTENERS
// ==========================================

// Web navigation
chrome.webNavigation.onBeforeNavigate.addListener(() => handleEvent("navigationStart"));

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === "complete") handleEvent("navigationComplete");
  if (changeInfo.pinned !== undefined) handleEvent(changeInfo.pinned ? "tabPinned" : "tabUnpinned");
  if (changeInfo.groupId !== undefined) handleEvent(changeInfo.groupId !== -1 ? "addedToGroup" : "removedFromGroup");
});

// Tab activity
chrome.tabs.onActivated.addListener(() => handleEvent("tabActivated"));
chrome.tabs.onCreated.addListener(() => handleEvent("tabCreated"));
chrome.tabs.onRemoved.addListener(() => handleEvent("tabRemoved"));

chrome.tabs.onMoved.addListener((tabId, moveInfo) => {
  const direction =
    moveInfo.fromIndex > moveInfo.toIndex ? "tabMovedLeft" :
    moveInfo.fromIndex < moveInfo.toIndex ? "tabMovedRight" : null;
  if (direction) handleEvent(direction);
});

chrome.tabs.onHighlighted.addListener((highlightInfo) => {
  handleEvent("tabHighlighted");
});

// Window events
chrome.windows.onCreated.addListener(() => handleEvent("windowCreated"));
chrome.windows.onRemoved.addListener(() => handleEvent("windowRemoved"));

// Download lifecycle
chrome.downloads.onCreated.addListener((downloadItem) => {
  // 1. Calculate how old the download is (in milliseconds)
  const downloadAge = Date.now() - new Date(downloadItem.startTime).getTime();
  
  // 2. The Ghost Filter: If the download started more than 10 seconds ago, 
  // it is a historical item loading on startup. Ignore it!
  if (downloadAge > 10000) return;

  // 3. Only trigger the start sound if it is actually in progress
  if (downloadItem.state !== "in_progress") return;

  handleEvent("downloadStarted");
  if (downloadItem.danger && downloadItem.danger !== "safe") handleEvent("downloadDangerous");
});

chrome.downloads.onChanged.addListener((delta) => {
  const id = delta.id;

  if (delta.filename?.current && !activeDownloadTrackers.has(id)) {
    chrome.downloads.search({ id }, ([item]) => {
      if (!item || item.state !== "in_progress") return;

      const tracker = {
        halfwayPlayed: false,
        createdAt: Date.now(),
        intervalId: null
      };

      tracker.intervalId = setInterval(() => {
        chrome.downloads.search({ id }, ([check]) => {
          if (!check) return;

          const { totalBytes, bytesReceived, state } = check;
          const secondsElapsed = (Date.now() - tracker.createdAt) / 1000;

          if (!tracker.halfwayPlayed && totalBytes > 0 && bytesReceived / totalBytes >= 0.5 && secondsElapsed >= 5) {
            tracker.halfwayPlayed = true;
            handleEvent("downloadHalfway");
          }

          if (state === "complete" || state === "interrupted") {
            clearInterval(tracker.intervalId);
            activeDownloadTrackers.delete(id);
          }
        });
      }, 500);

      activeDownloadTrackers.set(id, tracker);
    });
  }

  if (delta.state?.current === "complete") handleEvent("downloadComplete");
  if (delta.state?.current === "interrupted") handleEvent("downloadFailed");
  if (delta.danger?.current && delta.danger.current !== "safe") handleEvent("downloadDangerous");

  if (["complete", "interrupted"].includes(delta.state?.current)) {
    const tracker = activeDownloadTrackers.get(id);
    if (tracker?.intervalId) clearInterval(tracker.intervalId);
    activeDownloadTrackers.delete(id);
  }
});

// Sync settings live
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === "local" && changes.settings) {
    settings = changes.settings.newValue;
    console.log("Settings synced from storage.");
  }
});

// Global Keyboard Shortcuts
chrome.commands.onCommand.addListener(async (command) => {
  // LAZY WAKE-UP HYDRATION
  if (!settings) {
    await loadSettingsFromStorage();
  }
  
  if (!settings) return; 

  let selectedId = null;

  // 1. Catch your dedicated Default shortcut (e.g., if command has "default" in the name)
  if (command.toLowerCase().includes("default")) {
    selectedId = "default";
  }
  // 2. Catch the numbered shortcuts (e.g., "switch-soundpack-1")
  else if (command.startsWith("switch-soundpack-")) {
    const match = command.match(/\d+$/);
    if (!match) return; 

    const customPackIds = Object.keys(settings.customPacks ?? {}).sort();
    const targetIndex = parseInt(match[0], 10) - 1; 

    if (targetIndex < 0 || targetIndex >= customPackIds.length) {
      console.warn(`Requested custom soundpack slot ${targetIndex + 1} is empty.`);
      handleEvent("noSoundpack");
      return;
    }
    selectedId = customPackIds[targetIndex];
  }

  if (!selectedId) return;

  if (settings.activePackId === selectedId) {
    handleEvent("soundpackSwitched");
    return;
  }

  // --- THE ZERO-LAG SWAP ---
  settings.activePackId = selectedId;
  
  if (selectedId === "default") {
    try {
      const response = await fetch(DEFAULTS_URL);
      const defaults = await response.json();
      settings.events = defaults.events;
    } catch (err) {
      console.warn("Failed to fetch defaults for shortcut:", err);
    }
  } else {
    settings.events = structuredClone(settings.customPacks[selectedId].events);
  }

  handleEvent("soundpackSwitched");
  chrome.storage.local.set({ settings }).catch(err => console.warn("Storage save failed:", err));
});
