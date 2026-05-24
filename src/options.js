const defaultsUrl = chrome.runtime.getURL("defaults.json");
const activePreviews = [];
const MAX_PREVIEWS = 5;
let defaultSettings = null;
let settings = null;
const eventsContainer = document.getElementById("eventsContainer");
const packSelect = document.getElementById("soundpackSelect");

const eventGroups = [
  { headingKey: "groupNavigation", keys: ["navigationStart", "navigationComplete"] },
  { headingKey: "groupDownloads", keys: ["downloadStarted", "downloadHalfway", "downloadComplete", "downloadFailed", "downloadDangerous"] },
  { headingKey: "groupTabs", keys: ["tabActivated", "tabCreated", "tabRemoved", "tabMovedLeft", "tabMovedRight", "tabHighlighted", "tabPinned", "tabUnpinned", "addedToGroup", "removedFromGroup"] },
  { headingKey: "groupWindows", keys: ["windowCreated", "windowRemoved"] },
  { headingKey: "groupSoundpackEvents", keys: ["soundpackSwitched", "noSoundpack"] }
];

const getEventLabel = (key) => i18next.t(key, { defaultValue: key });
const formatPercent = (value) => `${Math.round(value * 100)}%`;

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
      if (msg) {
        if (el.tagName === 'INPUT' && el.type === 'text') {
          el.placeholder = msg;
        } else {
          el.textContent = msg;
        }
      }
    }
  });
  
  document.title = i18next.t("optionsTitle");
}

// AUDIO PREVIEW ENGINE (HTML5)
function updateLiveVolumes() {
  activePreviews.forEach(preview => {
    const baseVol = settings.events[preview.eventKey]?.volume ?? 1;
    preview.audio.volume = Math.min((settings.masterVolume ?? 1) * baseVol, 1);
  });
}

function playPreview(url, eventKey, testBtn) {
  if (!url) return;
  const audio = new Audio(url);
  
  // Calculate the live volume snapshot
  const getVol = () => {
     const baseVol = settings.events[eventKey]?.volume ?? 1;
     return Math.min((settings.masterVolume ?? 1) * baseVol, 1);
  };
  audio.volume = getVol();

  audio.onerror = () => {
    showErrorDialog(i18next.t("errPlayCorrupt"));
    if (testBtn) testBtn.disabled = true;
  };

  // We now store the audio object AND its parent key
  const previewObj = { audio, eventKey };

  audio.onended = () => {
    const index = activePreviews.indexOf(previewObj);
    if (index !== -1) activePreviews.splice(index, 1);
    audio.remove();
  };

  if (activePreviews.length >= MAX_PREVIEWS) {
    const oldest = activePreviews.shift();
    oldest.audio.pause(); oldest.audio.remove();
  }

  audio.play().catch(err => {
    showErrorDialog(i18next.t("errPlayGeneral"));
    if (testBtn) testBtn.disabled = true;
  });
  
  activePreviews.push(previewObj);
}

// UI RENDERING & LOGIC
function populatePackSelect() {
  packSelect.innerHTML = "";
  
  const defaultOpt = document.createElement("option");
  defaultOpt.value = "default";
  
  // Translation fallback
  const translatedName = i18next.t("defaultSoundsPack");
  defaultOpt.textContent = (translatedName && translatedName !== "defaultSoundsPack") ? translatedName : "Default Sounds";
  
  packSelect.appendChild(defaultOpt);

  if (settings.customPacks) {
    for (const [id, pack] of Object.entries(settings.customPacks)) {
      const opt = document.createElement("option");
      opt.value = id;
      opt.textContent = pack.name || i18next.t("customPackFallback");
      packSelect.appendChild(opt);
    }
  }

  // 1. Attempt to set the value to whatever is in memory
  packSelect.value = settings.activePackId || "default";
  
  // 2. If the ID we just tried to select doesn't exist in the dropdown, HTML5 forces packSelect.value to ""
  if (!packSelect.value) {
    packSelect.value = "default";
    settings.activePackId = "default";
    saveSettings(false);
  }
  
  const hasCustomPacks = Object.keys(settings.customPacks || {}).length > 0;
  document.getElementById("managePacksBtn").style.display = hasCustomPacks ? "inline-block" : "none";
}

packSelect.onchange = () => {
  const val = packSelect.value;
  settings.activePackId = val;

  settings.events = structuredClone(
    val === "default"
      ? defaultSettings.events
      : settings.customPacks?.[val]?.events ?? settings.events
  );

  renderUI();
  saveSettings(false);

  const { enabled, file, volume: switchVolume } = settings.events.soundpackSwitched ?? {};
  if (enabled && file) {
    playPreview(file, "soundpackSwitched", null);
  }
};

function createEventRow(key, config) {
  const wrapper = document.createElement("div");
  wrapper.className = "event-row";

  const eventName = getEventLabel(key);

  const headingId = `heading-${key}`;
  const title = document.createElement("h3");
  title.id = headingId;
  title.textContent = eventName;
  wrapper.appendChild(title);

  const enableContainer = document.createElement("div");
  enableContainer.style.display = "flex";
  enableContainer.style.alignItems = "center";
  enableContainer.style.gap = "12px";
  enableContainer.style.marginBottom = "12px";

  const enabledText = document.createElement("span");
  enabledText.textContent = i18next.t("enabledLabel");
  const switchLabelId = `switch-label-${key}`;
  enabledText.id = switchLabelId;
  enabledText.style.color = "var(--text-secondary)";
  enabledText.style.fontSize = "14px";

  const switchLabel = document.createElement("label");
  switchLabel.className = "switch";
  
  const enabledCheckbox = document.createElement("input");
  enabledCheckbox.type = "checkbox";
  enabledCheckbox.role = "switch"; 
  enabledCheckbox.checked = config.enabled;
  
  enabledCheckbox.setAttribute("aria-labelledby", switchLabelId);
  enabledCheckbox.setAttribute("aria-describedby", headingId);
  
  enabledCheckbox.onchange = () => settings.events[key].enabled = enabledCheckbox.checked;

  const sliderSpan = document.createElement("span");
  sliderSpan.className = "slider";
  sliderSpan.setAttribute("aria-hidden", "true");

  switchLabel.appendChild(enabledCheckbox);
  switchLabel.appendChild(sliderSpan);

  enableContainer.appendChild(switchLabel);
  enableContainer.appendChild(enabledText);
  wrapper.appendChild(enableContainer);

  const volumeLabel = document.createElement("label");
  volumeLabel.textContent = i18next.t("volumeLabel");
  const volumeSpan = document.createElement("span");
  volumeSpan.textContent = ` (${formatPercent(config.volume ?? 1)})`;
  volumeSpan.setAttribute("aria-hidden", "true");
  const volumeSlider = document.createElement("input");
  volumeSlider.type = "range";
  volumeSlider.min = "0"; volumeSlider.max = "100";
  volumeSlider.value = Math.round((config.volume ?? 1) * 100);
  
  volumeSlider.setAttribute("aria-label", i18next.t("volumeForEvent", { event: eventName }));
  
  volumeSlider.oninput = () => {
    const val = volumeSlider.value / 100;
    settings.events[key].volume = val;
    volumeSpan.textContent = ` (${formatPercent(val)})`;
    updateLiveVolumes();
  };
  volumeLabel.appendChild(volumeSlider);
  volumeLabel.appendChild(volumeSpan);
  wrapper.appendChild(volumeLabel);

  const fileRow = document.createElement("div");
  fileRow.className = "file-row";

  const customFileBtn = document.createElement("button");
  customFileBtn.className = "custom-file-button btn btn-reset btn-small";
  
  customFileBtn.setAttribute("aria-label", i18next.t("changeSoundForEvent", { event: eventName }));
  
  // Flexbox styling to align the icon and text neatly
  customFileBtn.style.display = "flex";
  customFileBtn.style.alignItems = "center";
  customFileBtn.style.gap = "6px";

  // Create the visual icon
  const iconSpan = document.createElement("span");
  iconSpan.innerHTML = "📂"; // You can swap this for an SVG later
  iconSpan.setAttribute("aria-hidden", "true"); // Prevents screen readers from announcing "Open file folder emoji"

  const filenameSpan = document.createElement("span");
  const filenameId = `filename-${key}`;
  filenameSpan.id = filenameId;
  
  customFileBtn.setAttribute("aria-describedby", filenameId);

  let displayFilename = config.originalFilename;
  if (!displayFilename && config.file && !config.file.startsWith("data:")) {
    displayFilename = config.file.split('/').pop(); 
  }
  
  filenameSpan.textContent = displayFilename || i18next.t("defaultSoundText");
  
  // Append the icon first, then the text
  customFileBtn.appendChild(iconSpan);
  customFileBtn.appendChild(filenameSpan);

  const filePicker = document.createElement("input");
  filePicker.type = "file";
  filePicker.accept = "audio/*";
  filePicker.style.display = "none";

  customFileBtn.onclick = () => filePicker.click();

  fileRow.appendChild(customFileBtn);
  fileRow.appendChild(filePicker);
  wrapper.appendChild(fileRow);

  const testBtn = document.createElement("button");
  testBtn.className = "btn btn-reset btn-small";
  
  testBtn.textContent = i18next.t("testButton");
  testBtn.disabled = !config.file;
  testBtn.setAttribute("aria-label", i18next.t("testEvent", { event: eventName }));
  
  wrapper.appendChild(testBtn);

  testBtn.onclick = () => {
    const fileUrl = settings.events[key].file;
    if (!fileUrl) return;
    playPreview(fileUrl, key, testBtn);
  };

  filePicker.onchange = () => {
    const file = filePicker.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      settings.events[key].file = dataUrl;
      settings.events[key].originalFilename = file.name;
      
      filenameSpan.textContent = file.name;
      
      testBtn.disabled = false;
      playPreview(dataUrl, key, testBtn);
    };
    reader.readAsDataURL(file);
  };

  return wrapper;
}

function renderUI() {
  populatePackSelect();
  eventsContainer.innerHTML = "";

  const masterSection = document.createElement("section");
  masterSection.className = "master-volume-section";
  
  const heading = document.createElement("h2");
  heading.textContent = i18next.t("masterSettings") || "Master Settings";
  masterSection.appendChild(heading);

  const toggleContainer = document.createElement("div");
  toggleContainer.style.display = "flex";
  toggleContainer.style.justifyContent = "space-between";
  toggleContainer.style.alignItems = "center";
  toggleContainer.style.marginBottom = "24px";

  const toggleLabelText = document.createElement("span");
  toggleLabelText.style.fontWeight = "500";
  toggleLabelText.style.color = "var(--text-primary)";
  toggleLabelText.textContent = i18next.t("masterEnableText");
  toggleLabelText.id = "masterEnableLabel";

  const switchLabel = document.createElement("label");
  switchLabel.className = "switch";

  const enableInput = document.createElement("input");
  enableInput.type = "checkbox";
  enableInput.setAttribute("role", "switch");
  enableInput.checked = settings.enabled !== false; 
  enableInput.setAttribute("aria-labelledby", "masterEnableLabel");

  enableInput.onchange = () => {
    settings.enabled = enableInput.checked;
    saveSettings(false); 
  };

  const sliderSpan = document.createElement("span");
  sliderSpan.className = "slider";
  sliderSpan.setAttribute("aria-hidden", "true");

  switchLabel.appendChild(enableInput);
  switchLabel.appendChild(sliderSpan);

  toggleContainer.appendChild(toggleLabelText);
  toggleContainer.appendChild(switchLabel);
  masterSection.appendChild(toggleContainer);

  const volumeContainer = document.createElement("div");
  volumeContainer.style.display = "flex";
  volumeContainer.style.alignItems = "center";
  
  const label = document.createElement("label");
  label.textContent = `${i18next.t("volumeLabel")}: `;
  
  const slider = document.createElement("input");
  slider.type = "range"; 
  slider.min = "0"; 
  slider.max = "100";
  slider.value = Math.round((settings.masterVolume ?? 1) * 100);
  slider.setAttribute("aria-label", `${i18next.t("masterVolume")}`);
  
  const valueSpan = document.createElement("span");
  valueSpan.textContent = ` (${formatPercent(slider.value / 100)})`;
  valueSpan.setAttribute("aria-hidden", "true"); 

  slider.oninput = () => {
    const val = slider.value / 100;
    settings.masterVolume = val;
    valueSpan.textContent = ` (${formatPercent(val)})`;
    updateLiveVolumes(); // <--- Add this line
  };
  
  slider.onchange = () => saveSettings(false);

  label.appendChild(slider);
  label.appendChild(valueSpan);
  volumeContainer.appendChild(label);
  masterSection.appendChild(volumeContainer);

  eventsContainer.appendChild(masterSection);

  eventGroups.forEach((group) => {
    const groupHeader = document.createElement("h2");
    groupHeader.className = "section-heading";
    groupHeader.textContent = i18next.t(group.headingKey);
    eventsContainer.appendChild(groupHeader);

    group.keys.forEach((key) => {
      const config = settings.events[key] || {};
      eventsContainer.appendChild(createEventRow(key, config));
    });
  });
}

function saveSettings(showMsg = true) {
  if (settings.activePackId !== "default") {
    if (!settings.customPacks) settings.customPacks = {};
    settings.customPacks[settings.activePackId].events = structuredClone(settings.events);
  }

  chrome.storage.local.set({ settings }).then(() => {
    if (showMsg) showStatusMessage(i18next.t("settingsSaved"));
  });
}

function showStatusMessage(message) {
  const statusDiv = document.getElementById("statusMessage");
  statusDiv.textContent = message;
  setTimeout(() => statusDiv.textContent = "", 3000);
}

// ==========================================
// MODALS LOGIC
// ==========================================
const createModal = document.getElementById("packModal");
const manageModal = document.getElementById("manageModal");
const deleteModal = document.getElementById("deleteModal");
const exportModal = document.getElementById("exportModal");
const resetModal = document.getElementById("resetModal");
const errorModal = document.getElementById("errorModal");
const errorModalText = document.getElementById("errorModalText");
const closeErrorModalBtn = document.getElementById("closeErrorModalBtn");
let previousActiveElement = null;

function trapFocus(modal) {
  modal.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;

    const focusable = Array.from(modal.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'))
      .filter(el => !el.disabled && el.style.display !== 'none' && el.offsetParent !== null);
    
    if (focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (e.shiftKey) {
      if (document.activeElement === first || document.activeElement === modal) {
        e.preventDefault();
        last.focus();
      }
    } else {
      if (document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
  });
}

trapFocus(createModal);
trapFocus(manageModal);
trapFocus(deleteModal);
trapFocus(exportModal);
trapFocus(resetModal);
trapFocus(errorModal);

function openModal(modal, focusTarget) {
  previousActiveElement = document.activeElement;
  modal.style.display = "flex";
  
  setTimeout(() => {
    if (focusTarget) {
      focusTarget.focus();
      if (typeof focusTarget.select === 'function') {
        focusTarget.select();
      }
    } else {
      const firstFocusable = modal.querySelector('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])');
      if (firstFocusable) {
        firstFocusable.focus();
      } else {
        modal.setAttribute("tabindex", "-1");
        modal.focus();
      }
    }
  }, 10);
}

function closeModal(modal) {
  modal.style.display = "none";
  if (previousActiveElement) previousActiveElement.focus();
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (createModal.style.display === 'flex') document.getElementById("cancelModalBtn").click();
    else if (manageModal.style.display === 'flex') document.getElementById("cancelManageBtn").click();
    else if (deleteModal.style.display === 'flex') document.getElementById("cancelDeleteBtn").click();
    else if (exportModal.style.display === 'flex') document.getElementById("cancelExportBtn").click();
    else if (resetModal.style.display === 'flex') document.getElementById("cancelResetBtn").click();
    else if (errorModal.style.display === 'flex') document.getElementById("closeErrorModalBtn").click();
    else if (typeof conflictModal !== "undefined" && conflictModal.style.display === 'flex') document.getElementById("btnCancelConflict").click();
  }
});

document.getElementById("closeTabBtn").onclick = () => window.close();
closeErrorModalBtn.onclick = () => closeModal(errorModal);

function showErrorDialog(message) {
  errorModalText.textContent = message;
  openModal(errorModal, closeErrorModalBtn);
}

// --- CREATE MODAL ---
const nameInput = document.getElementById("packNameInput");
const confirmModalBtn = document.getElementById("confirmModalBtn");

document.getElementById("newPackBtn").onclick = () => {
  nameInput.value = i18next.t("newPackFallback") || "New Soundpack";
  openModal(createModal, nameInput);
};

document.getElementById("cancelModalBtn").onclick = () => closeModal(createModal);

nameInput.addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    confirmModalBtn.click();
  }
});

confirmModalBtn.onclick = () => {
  const enteredName = nameInput.value.trim();
  const packName = enteredName || i18next.t("newPackFallback") || "New Soundpack";
  const packId = "pack_" + Date.now();
  
  if (!settings.customPacks) settings.customPacks = {};
  settings.customPacks[packId] = {
    name: packName,
    events: structuredClone(defaultSettings.events)
  };
  
  settings.activePackId = packId;
  settings.events = structuredClone(defaultSettings.events);
  
  closeModal(createModal);
  saveSettings(false);
  renderUI();
};

// --- MANAGE MODAL (Bulk Rename & Delete) ---
const managePackList = document.getElementById("managePackList");
let pendingRenames = {};
let pendingDeletes = new Set();

document.getElementById("managePacksBtn").onclick = () => {
  managePackList.innerHTML = "";
  pendingRenames = {};
  pendingDeletes.clear();
  const saveManageBtn = document.getElementById("saveManageBtn");
  saveManageBtn.classList.remove("btn-danger");
  saveManageBtn.classList.add("btn-save");

  for (const [id, pack] of Object.entries(settings.customPacks)) {
    const tr = document.createElement("tr");
    tr.style.borderBottom = "1px solid var(--border-color)";
    tr.style.background = "var(--surface-color)";

    const tdDelete = document.createElement("td");
    tdDelete.style.padding = "8px";
    tdDelete.style.textAlign = "center";
    
    const deleteBox = document.createElement("input");
    deleteBox.type = "checkbox";
    deleteBox.setAttribute("aria-label", i18next.t("deletePackAria", { name: pack.name }) || `${pack.name}`);
    
    const tdName = document.createElement("td");
    tdName.style.padding = "8px";
    
    const packNameInput = document.createElement("input");
    packNameInput.type = "text";
    packNameInput.value = pack.name || "";
    packNameInput.style.width = "100%";
    packNameInput.style.boxSizing = "border-box";
    packNameInput.style.margin = "0";
    
    deleteBox.onchange = () => {
      if (deleteBox.checked) pendingDeletes.add(id);
      else pendingDeletes.delete(id);
      
      packNameInput.style.textDecoration = deleteBox.checked ? "line-through" : "none";
      packNameInput.style.opacity = deleteBox.checked ? "0.5" : "1";

      if (pendingDeletes.size > 0) {
        saveManageBtn.classList.remove("btn-save");
        saveManageBtn.classList.add("btn-danger");
      } else {
        saveManageBtn.classList.remove("btn-danger");
        saveManageBtn.classList.add("btn-save");
      }
    };

    packNameInput.oninput = () => {
      pendingRenames[id] = packNameInput.value.trim();
    };

    tdDelete.appendChild(deleteBox);
    tdName.appendChild(packNameInput);
    tr.appendChild(tdDelete);
    tr.appendChild(tdName);
    managePackList.appendChild(tr);
  }
  openModal(manageModal, document.getElementById("manageModalTitle"));
};

document.getElementById("cancelManageBtn").onclick = () => closeModal(manageModal);

document.getElementById("saveManageBtn").onclick = () => {
  if (pendingDeletes.size > 0) {
    closeModal(manageModal);
    
    const count = pendingDeletes.size;
    const isSingle = count === 1;

    const titleText = i18next.t("modalDeleteMultipleTitle", { count: count }) 
      || (isSingle ? "Delete Soundpack?" : `Delete ${count} Packs?`);
    document.getElementById("deleteModalTitle").textContent = titleText;
    
    const modalText = i18next.t("modalDeleteMultipleText", { count: count }) 
      || (isSingle 
          ? "Are you sure you want to delete this soundpack? This cannot be undone." 
          : "Are you sure you want to delete these soundpacks? This cannot be undone.");
    document.getElementById("deleteModalText").textContent = modalText;
    
    openModal(deleteModal, document.getElementById("cancelDeleteBtn"));
  } else {
    applyManageChanges();
    closeModal(manageModal);
  }
};

function applyManageChanges() {
  let requiresUiUpdate = false;

  for (const [id, newName] of Object.entries(pendingRenames)) {
    if (newName && settings.customPacks[id].name !== newName) {
      settings.customPacks[id].name = newName;
      requiresUiUpdate = true;
    }
  }

  if (pendingDeletes.size > 0) {
    pendingDeletes.forEach(id => {
      delete settings.customPacks[id];
      if (settings.activePackId === id) {
        settings.activePackId = "default";
        settings.events = structuredClone(defaultSettings.events);
      }
    });
    requiresUiUpdate = true;
  }

  if (requiresUiUpdate) {
    saveSettings(true);
    renderUI();
  }
}

document.getElementById("cancelDeleteBtn").onclick = () => closeModal(deleteModal);
document.getElementById("confirmDeleteBtn").onclick = () => {
  applyManageChanges(); 
  closeModal(deleteModal);
};

// --- RESET PACK ---
document.getElementById("resetButton").onclick = () => {
  if (!defaultSettings) return;
  openModal(resetModal, document.getElementById("cancelResetBtn"));
};

document.getElementById("cancelResetBtn").onclick = () => closeModal(resetModal);

document.getElementById("confirmResetBtn").onclick = () => {
  settings = structuredClone(defaultSettings);
  
  settings.customPacks = {};
  settings.activePackId = "default";

  saveSettings(true);
  renderUI();
  closeModal(resetModal);
};

// --- EXPORT PACK(S) ---
const exportPackList = document.getElementById("exportPackList");

document.getElementById("exportButton").onclick = () => {
  exportPackList.innerHTML = "";

  const createCheckbox = (id, name) => {
    const label = document.createElement("label");
    label.style.display = "flex";
    label.style.alignItems = "center";
    label.style.gap = "8px";
    label.style.cursor = "pointer";
    label.style.color = "var(--text-primary)";
    label.style.fontSize = "14px";
    
    const cb = document.createElement("input");
    cb.type = "checkbox";
    cb.value = id;
    cb.checked = (id === settings.activePackId); 

    label.appendChild(cb);
    label.appendChild(document.createTextNode(name));
    exportPackList.appendChild(label);
  };

  createCheckbox("default", i18next.t("defaultSoundsPack") || "Default Sounds");
  if (settings.customPacks) {
    for (const [id, pack] of Object.entries(settings.customPacks)) {
      createCheckbox(id, pack.name || i18next.t("customPackFallback"));
    }
  }

  openModal(exportModal, exportPackList.querySelector('input[type="checkbox"]'));
};

document.getElementById("cancelExportBtn").onclick = () => closeModal(exportModal);

document.getElementById("confirmExportBtn").onclick = async () => {
  if (typeof JSZip === "undefined") {
    showErrorDialog(i18next.t("errJSZip"));
    return;
  }

  const checkboxes = Array.from(exportPackList.querySelectorAll('input[type="checkbox"]:checked'));
  if (checkboxes.length === 0) {
    showErrorDialog(i18next.t("errSelectExport"));
    return;
  }

  const zip = new JSZip();
  const isMultiPack = checkboxes.length > 1;

  for (const cb of checkboxes) {
    const packId = cb.value;
    let packName = i18next.t("defaultSoundsPack") || "Default Sounds";
    let eventsToExport = defaultSettings.events;

    if (packId !== "default" && settings.customPacks[packId]) {
      packName = settings.customPacks[packId].name;
      eventsToExport = settings.customPacks[packId].events;
    }

    const folderName = packName.replace(/[^a-z0-9]/gi, '_');
    const baseFolder = isMultiPack ? zip.folder(folderName) : zip;
    const soundsFolder = baseFolder.folder("sounds");

    const packData = { name: packName, events: {} };

    if (packId === "default") {
      packData.masterVolume = settings.masterVolume ?? 1.0;
      packData.enabled = settings.enabled !== false;
    }

    for (const [key, config] of Object.entries(eventsToExport)) {
      packData.events[key] = { 
        enabled: config.enabled, 
        volume: config.volume,
        file: config.file,
        originalFilename: config.originalFilename
      };
      
      if (config.file && config.file.startsWith("data:")) {
        const base64Data = config.file.split(",")[1];
        const filename = config.originalFilename || `${key}.ogg`;
        soundsFolder.file(filename, base64Data, { base64: true });
        
        packData.events[key].file = `sounds/${filename}`;
        packData.events[key].originalFilename = filename;
      }
    }

    baseFolder.file("soundpack.json", JSON.stringify(packData, null, 2));
  }

  const blob = await zip.generateAsync({ 
    type: "blob",
    compression: "DEFLATE",
    compressionOptions: { level: 5 }
  });
  
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  
  let downloadName = "soundpacks.nsp";
  if (!isMultiPack) {
    const singleName = checkboxes[0].nextSibling.textContent;
    downloadName = `${singleName.replace(/[^a-z0-9]/gi, '_').toLowerCase()}.nsp`;
  }
  
  a.download = downloadName;
  a.click();
  URL.revokeObjectURL(url);
  
  closeModal(exportModal);
};

// ==========================================
// BULK IMPORT ENGINE & COLLISION HANDLING
// ==========================================
const conflictModal = document.getElementById("conflictModal");
if (conflictModal) trapFocus(conflictModal);

function showConflictModal(packName) {
  return new Promise((resolve) => {
    const text = document.getElementById("conflictModalText");
    const renameInput = document.getElementById("conflictRenameInput");
    
    text.textContent = i18next.t("conflictText", { name: packName }) || `A soundpack named "${packName}" already exists. Would you like to overwrite it, or save this import as a new pack?`;
    renameInput.value = `${packName} (1)`; 

    const btnOverwrite = document.getElementById("btnOverwriteConflict");
    const btnRename = document.getElementById("btnRenameConflict");
    const btnCancel = document.getElementById("btnCancelConflict");

    const cleanup = () => {
      btnOverwrite.onclick = null;
      btnRename.onclick = null;
      btnCancel.onclick = null;
      closeModal(conflictModal);
    };

    btnOverwrite.onclick = () => { cleanup(); resolve({ action: "overwrite" }); };
    btnRename.onclick = () => {
      const newName = renameInput.value.trim() || `${packName} (1)`;
      cleanup();
      resolve({ action: "rename", newName });
    };
    btnCancel.onclick = () => { cleanup(); resolve({ action: "cancel" }); };

    openModal(conflictModal, renameInput);
  });
}

async function importSettings(fileInput) {
  // Normalize the input so we can handle 1 file or 50 files seamlessly
  let files = [];
  if (fileInput instanceof FileList) {
    files = Array.from(fileInput);
  } else if (Array.isArray(fileInput)) {
    files = fileInput;
  } else {
    files = [fileInput];
  }

  let totalImportedCount = 0;

  for (const file of files) {
    try {
      if (typeof JSZip === "undefined") {
        showErrorDialog(i18next.t("errJSZip"));
        return;
      }

      const zip = await JSZip.loadAsync(file);
      const jsonFiles = zip.file(/soundpack\.json$/i);

      if (jsonFiles.length === 0) throw new Error("NO_JSON_FOUND");

      for (const jsonFile of jsonFiles) {
        const manifestText = await jsonFile.async("text");
        const rawImport = JSON.parse(manifestText);

        const folderPath = jsonFile.name.replace(/soundpack\.json$/i, "");
        const sourceEvents = rawImport.events ? rawImport.events : rawImport;
        
        // The Doomsday Fallback (Safely checks rawImport.name, then folderPath, then the outer file's name)
        let packName = rawImport.name;
        if (!packName) {
          packName = folderPath 
            ? folderPath.replace(/\/$/, '').replace(/[_-]/g, ' ') 
            : (file.name ? file.name.replace(/\.nsp$/i, '').replace(/[_-]/g, ' ') : "Imported Soundpack");
        }

        let targetPackId = "pack_" + Date.now() + "_" + Math.floor(Math.random() * 1000);
        let existingId = Object.keys(settings.customPacks || {}).find(id => settings.customPacks[id].name === packName);

        const defaultName = i18next.t("defaultSoundsPack") || "Default Sounds";
        if (!existingId && (packName === defaultName || packName === "Default Sounds")) {
          existingId = "default";
        }

        if (existingId) {
          // Because of 'await', if you import 5 conflicting files, it will queue these modals up one by one perfectly!
          const resolution = await showConflictModal(packName);
          
          if (resolution.action === "cancel") {
            continue; 
          } else if (resolution.action === "overwrite") {
            targetPackId = existingId; 
          } else if (resolution.action === "rename") {
            packName = resolution.newName; 
          }
        }

        if (rawImport.masterVolume !== undefined) settings.masterVolume = rawImport.masterVolume;
        if (rawImport.enabled !== undefined) settings.enabled = rawImport.enabled;

        const mergedEvents = structuredClone(defaultSettings.events);
        if (sourceEvents) {
          for (const key in sourceEvents) {
            if (mergedEvents[key]) {
              mergedEvents[key] = { ...mergedEvents[key], ...sourceEvents[key] };
            }
          }
        }

        const finalPack = { name: packName, events: mergedEvents };
        
        for (const [key, eventConfig] of Object.entries(finalPack.events)) {
          if (eventConfig.originalFilename) {
            const exactZipPath = folderPath + "sounds/" + eventConfig.originalFilename;
            const audioFile = zip.file(exactZipPath);
            
            if (audioFile) {
              const base64Data = await audioFile.async("base64");
              const ext = eventConfig.originalFilename.split('.').pop().toLowerCase();
              const mimeType = ext === 'mp3' ? 'audio/mpeg' : (ext === 'wav' ? 'audio/wav' : 'audio/ogg');
              
              eventConfig.file = `data:${mimeType};base64,${base64Data}`;
            }
          }
        }

        if (targetPackId === "default") {
          settings.activePackId = "default";
          settings.events = finalPack.events;
        } else {
          if (!settings.customPacks) settings.customPacks = {};
          settings.customPacks[targetPackId] = finalPack;
          settings.activePackId = targetPackId;
          settings.events = finalPack.events;
        }
        
        totalImportedCount++;
      }
    } catch (err) {
      console.warn(`Import failed for file: ${file.name}`, err);
      if (err.message === "NO_JSON_FOUND") {
        showErrorDialog(i18next.t("errNoJson") || `No soundpack.json found in ${file.name}.`);
      } else {
        showErrorDialog(i18next.t("importErrorZip") || `Failed to import ${file.name}.`);
      }
    }
  } // <-- End of outer file loop

  // Only save and refresh the UI once all files are completely processed
  if (totalImportedCount > 0) {
    closeModal(document.getElementById("errorModal"));
    saveSettings(false);
    renderUI();
    
    const statusMsg = document.getElementById("statusMessage");
    if (statusMsg) {
      statusMsg.textContent = i18next.t("importSuccess", { count: totalImportedCount }) || `Imported ${totalImportedCount} soundpack(s) successfully!`;
      setTimeout(() => statusMsg.textContent = "", 3000);
    }
  }
}

// Data Handling Buttons
document.getElementById("saveButton").onclick = saveSettings;

const importInput = document.getElementById("importFileInput");

// HYBRID IMPORT TRIGGER: Chrome API for custom labels, HTML fallback for Firefox
document.getElementById("importButton").onclick = async () => {
  if (window.showOpenFilePicker) {
    try {
      const fileHandles = await window.showOpenFilePicker({
        types: [{
          description: i18next.t("nspFileDescription") || 'Navigation Sounds Pack',
          accept: { 
            'application/soundpack': ['.nsp']
          }
        }],
        excludeAcceptAllOption: true,
        multiple: true // <-- THIS ALLOWS BULK SELECTION IN CHROME!
      });
      
      const files = [];
      for (const handle of fileHandles) {
        files.push(await handle.getFile());
      }
      
      importSettings(files);
    } catch (err) {
      if (err.name !== 'AbortError') console.warn("File picker error:", err);
    }
  } else {
    // Firefox Fallback
    importInput.click();
  }
};

importInput.onchange = (e) => {
  if (e.target.files.length > 0) {
    importSettings(e.target.files); // <-- SEND THE WHOLE LIST, NOT JUST [0]
  }
  e.target.value = ""; 
};

// ==========================================
// GLOBAL ERROR CATCHERS
// ==========================================
window.onerror = function(message, source, lineno, colno, error) {
  console.warn("Caught global error:", message);
  showErrorDialog(i18next.t("errGeneralFallback") || "An unexpected error occurred.");
  return true; 
};

window.addEventListener('unhandledrejection', function(event) {
  console.warn("Caught unhandled promise:", event.reason);
  showErrorDialog(i18next.t("errGeneralFallback") || "An unexpected error occurred.");
  event.preventDefault(); 
});

// ==========================================
// INITIALIZATION & BOOTSTRAP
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

async function loadSettings() {
  const stored = await chrome.storage.local.get("settings");
  const defaultsResp = await fetch(defaultsUrl);
  defaultSettings = await defaultsResp.json();
  
  settings = stored.settings || {};

  // THE FIX: Deep Structural Repair
  // If the database has partial data (e.g., from the popup), rebuild the missing pieces
  if (!settings.events) settings.events = structuredClone(defaultSettings.events);
  if (settings.masterVolume === undefined) settings.masterVolume = defaultSettings.masterVolume;
  if (settings.enabled === undefined) settings.enabled = defaultSettings.enabled;

  if (!settings.activePackId) settings.activePackId = "default";
  if (!settings.customPacks) settings.customPacks = {};
  
  renderUI();
}

initI18n().then(() => {
  applyI18n();
  loadSettings();
});