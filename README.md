# Navigation Sounds

<div align="center">
  <img src="./images/icons/logo-readme.svg" width="250" alt="A minimalist logo of a white line-art speaker icon emitting two angled sound waves that neatly frame the bold letters &quot;NS&quot;">
  <br>
</div>

## Put the sound back in web navigation.

Remember the days of old when Windows used to play those classic system sounds for browser events? Think of that, but on steroids. 

Navigation Sounds is a browser extension that puts the sound back in web navigation, giving you customizable audio feedback for your clicks, tabs, downloads, and more.

## Features

* **Event-Driven Audio:** Sounds for navigation, tab creation and removal, tab group and window management, and download progress.
* **Custom Soundpacks:** Create, name, and manage multiple soundpacks. 
* **Keyboard Shortcuts:** Seamlessly swap between your favorite soundpacks on the fly using shortcut keys.
* **Auditory System Alerts:** Get immediate audio confirmation when a soundpack is activated, or an alert if a soundpack doesn't exist for the slot number you tried to select.
* **Local Storage:** Audio files are converted to base64 and stored securely via the `unlimitedStorage` API.
* **Granular Audio Control:** Master volume and per-event volume sliders.
* **Accessibility-First Design:** Fully keyboard navigable with comprehensive screen-reader support, dynamic ARIA labels, and focus-trapped modals.
* **Manifest V3 Optimized:** Built for modern browsers using the Offscreen Document API for zero-latency, background-compliant audio playback.
* **Bulk Import & Export:** Export single or multiple custom soundpacks to a `.nsp` file and import them anywhere.
* **i18n Support:** Fully localized for international users.

## How to Use Navigation Sounds

Navigation Sounds is designed to be highly customizable while remaining completely accessible and keyboard-friendly. Here is how to get the most out of your auditory experience.

### The Basics

When you open the extension options, you will find the **Master Settings** at the top.
* **Enable/Disable:** A master switch to turn all extension sounds on or off instantly.
* **Master Volume:** Controls the global output level. This works in tandem with individual event volumes, acting as an upper limit for all sounds.

<img src="./images/screenshots/store/1-options.png" alt="Screenshot of the Navigation Sounds options page. The soundpack dropdown, master volume and controls for a few sound events are shown. Buttons at the bottom include import, export, reset and save" width="700">

<img src="./images/screenshots/store/6-soundpacks.png" alt="Screenshot showing the open soundpack list with three available soundpacks: &quot;Default Sounds,&quot; &quot;TeamTalk,&quot; and &quot;Test,&quot; which is selected" width="700">

### Managing Soundpacks

The extension comes with a "Default Sounds" profile out of the box, but the real power comes from building your own.
* **Create a Soundpack:** Click the **New** button next to the soundpack dropdown, give it a name, and start customizing.
* **Switch Soundpacks:** Use the dropdown menu to seamlessly swap between your created themes.
* **Manage Soundpacks:** Click **Manage Soundpacks** to bulk-rename or delete your custom creations.

<img src="./images/screenshots/store/2-create.png" alt="Screenshot of the New Soundpack dialog. &quot;New Soundpack&quot; is selected. Cancel and create buttons are below the edit field" width="700">

<img src="./images/screenshots/store/3-manage.png" alt="Screenshot of the Manage Soundpacks dialog. The &quot;TeamTalk&quot; soundpack is renamed, and the &quot;Test&quot; soundpack is checked for deletion. Cancel and Save Changes buttons are at the bottom, with the Save Changes button in red" width="700">

### Customizing Events

You have granular control over several browser events (Navigation, Tabs, Downloads, and Windows).
* **Enable/Disable Events:** Don't want a sound for opening a new tab? Just toggle that specific event off.
* **Upload Custom Audio:** Click the file button (showing the current sound name) next to any event to upload your own audio file. Any format supported by the browser will work. This includes `.mp3`, `.ogg`, and even `.flac`.
* **Per-Event Volume:** Adjust the slider to mix your soundpack perfectly. 
* **Test in Real-Time:** Click the **Test** button to hear your sound. If you adjust the volume slider while the sound is playing, the audio will update in real-time.

### 📦 Importing & Exporting (.nsp files)

Navigation Sounds uses the zip format with a dedicated extension **`.nsp` (Navigation Sounds Pack)** to make sharing and backing up your themes incredibly easy.
* **To Export:** Click **Export Soundpack**, check the boxes next to the packs you want to save, and click Export. The extension will package them all into a single `.nsp` file for safekeeping. If you want to save your current master volume, select the **Default Sounds** checkbox.
* **To Import:** Click **Import Soundpack** and select one or multiple `.nsp` files. The extension will automatically parse them, install the audio data, and even prompt you if a soundpack with the same name already exists so you can choose to rename or overwrite it.

<img src="./images/screenshots/store/4-export.png" alt="Screenshot of the Export Soundpacks dialog. The &quot;Default Sounds&quot; and &quot;TeamTalk&quot; items are checked. Cancel and Export buttons are at the bottom" width="700">

<img src="./images/screenshots/store/5-overwrite.png" alt="Screenshot of the Overwrite Soundpacks dialog. A message is shown explaining that this soundpack already exists. Below that is an edit field with the text &quot;TeamTalk (1)&quot; selected. Cancel, Overwrite and Save as New buttons are at the bottom" width="700">

### ⌨️ Keyboard Shortcuts & System Alerts

You don't need to open the options menu every time you want to switch up your audio theme. Navigation Sounds fully supports the native browser keyboard shortcut API.
1. Navigate to your browser's extension shortcuts manager (Chrome: `chrome://extensions/shortcuts`, Edge: `edge://extensions/shortcuts`, Firefox: `about:addons`, click the gear/tools button, and select Manage Extension Shortcuts).
2. Locate **Navigation Sounds** and bind your preferred keystrokes to your custom soundpacks.

**Auditory Feedback:** The extension includes dedicated audio triggers for these shortcuts. You will hear a confirmation sound when successfully switching soundpacks on the fly, and a distinct error tone if you trigger a shortcut but the requested soundpack slot doesn't exist. Both of these alerts can be customized or muted in the options menu under the **Soundpack Events** category.

## What's New

### 1.10: Silence download sounds on startup

* Fixed a bug causing the download started sound to play for all files in download history when launching the browser

### V1.05: Initial release!

Not much to put here. Just have fun and enjoy! If there are any bugs, feel free to create  an issue.

## Installation (Developer Mode)

### Step 1: Build the Extension
1. Download or clone this repository.
2. Open a terminal in the root directory and run the build script:
   ```bash
   node build.js
   ```
3. You will now have optimized extensions generated in the `dist/chrome` and `dist/firefox` folders.

### Step 2: Load into Chrome & Microsoft Edge
1. Navigate to `chrome://extensions` (Chrome) or `edge://extensions` (Edge).
2. Enable **Developer mode** via the toggle switch in the top corner.
3. Click **Load unpacked** and select the generated `dist/chrome` directory.

### Step 2: Load into Firefox
1. Open Firefox and navigate to `about:debugging#/runtime/this-firefox`.
2. Click **Load Temporary Add-on...**
3. Select the `manifest.json` file inside the generated `dist/firefox` directory.

## Translations

Want to see Navigation Sounds in your native language? I'd love your help! Because the extension uses `i18next`, adding a new language is as simple as adding a new block to the `translations.json` file. 

Feel free to fork the repository, add your translations, and open a Pull Request.

## Credits

A huge thank you to the following creators and audio designers for some of the default sounds used in this extension:
* **Goldfingas:** Download Failed sound.
* **Andre Louis:** Navigation Start, Navigation Complete, and Tab Highlighted sounds.
* The rest have been gathered from random places on the web over the years, or made by me.

## Built With

* Vanilla JavaScript, HTML, CSS
* [JSZip](https://stuk.github.io/jszip/) - For multi-pack export/import
* [i18next](https://www.i18next.com/) - For seamless localization

## License

This project is licensed under the GNU General Public License v3.0 (GPLv3). 

You are free to use, modify, and distribute this software, provided that any derivative works are also open-source and licensed under the same GPLv3 terms. See the `LICENSE` file for more details.