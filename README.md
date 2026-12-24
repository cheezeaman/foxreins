# Foxreins: let Claude click and type in Firefox (safely)

Foxreins lets the Claude desktop app use your **Firefox**: open pages, click, type, choose
dropdowns, read pages and take screenshots, while you watch. It has two parts:

* **A Firefox add-on** (the `extension` folder) that does the clicking and reading.
* **A small local server** (`server\foxreins-server.js`) that Claude starts. It passes Claude's
  requests to the add-on. It only accepts connections from this PC (127.0.0.1) and only from an
  add-on that knows your secret.

Nothing is installed from the internet except Node.js. There is no telemetry, no account and no cost.

## Safety rules that are built in

| Rule | How it works |
|---|---|
| Local only | The server listens on 127.0.0.1 only. Web pages are refused (403). The add-on must prove it knows the shared secret. |
| Allowed sites | Every website is allowed by default (`*`). You can narrow this to a list of sites in Settings; tabs on other sites are then hidden from Claude. |
| You can see it | An orange frame and a **STOP** button appear on every tab Claude is controlling. The toolbar icon shows **ON**. |
| One-click stop | **STOP** on the page, in the toolbar menu, or **Alt+Shift+X**. Everything is blocked until you press **Resume**. STOP stays on even after a Firefox restart. |
| Never types passwords | Password, PIN, 2FA and similar secret fields are refused. Claude pauses and shows *"Claude is waiting for you"*; you type it yourself. |
| Asks before changes | Claude is told to explain every change in chat and wait for your OK. On top of that, any button that looks like it saves or changes something (Apply, Save, Submit, OK, Reset, Reboot, power buttons, Delete...) opens a separate **"Claude wants to make a change"** window. Only a real click from you on **Allow once** lets it through. |
| Certificates | Certificate checks are never switched off. You accept self-signed certificates (common on routers, switches and server admin pages) by hand, once. |
| Audit log | Every action is logged in Firefox (toolbar > Audit log) and in `%USERPROFILE%\.foxreins\audit.log`. |

Foxreins runs in your normal Firefox profile, so Claude can use the sites you are logged into.
If you'd rather keep that separate, install the add-on in a second Firefox profile instead
(`firefox.exe -P` lets you create one); everything else works the same.

---

## One-time setup (about 10 minutes)

### Step 1: Install Node.js
Download the **LTS** version from https://nodejs.org and install it with the default options.
Then open **Command Prompt** (press Windows key, type `cmd`, press Enter) and check it works:

```bat
node --version
```

### Step 2: Get the code
With Git (recommended, so you can update with one click later):

```bat
git clone https://github.com/cheezeaman/foxreins.git
```

Or download the repository as a zip from GitHub and unzip it. Put the `foxreins` folder anywhere
you like; the examples below use `%USERPROFILE%\foxreins`. Replace that with your own path.

### Step 3: Get your shared secret
```bat
node "%USERPROFILE%\foxreins\server\foxreins-server.js" --show-secret
```
This creates a secret that is unique to your PC, and prints it with a short fingerprint. Keep it to
yourself; you will paste it into Firefox in Step 5.

### Step 4: Tell the Claude desktop app about Foxreins
1. Print the exact text to paste (with your folder's path filled in):
   ```bat
   node "%USERPROFILE%\foxreins\server\foxreins-server.js" --print-config
   ```
2. In the Claude app: **Settings > Developer > Edit Config**. This opens the folder with
   `claude_desktop_config.json`. Open that file in Notepad, for example:
   ```bat
   notepad "<that folder>\claude_desktop_config.json"
   ```
   * If the file is empty or only has `{}`, replace everything with the printed text.
   * If it already has other settings, add `"mcpServers": { "foxreins": { ... } }` as another
     top-level entry (with a comma between entries). If `"mcpServers"` already exists, add only
     the `"foxreins": { ... }` part inside it.
3. Save the file, then **fully quit Claude** (right-click its icon by the clock > Quit) and start it again.
4. In Settings > Developer you should now see **foxreins** listed as running.

> Using Claude Code instead? Run this instead of step 4:
> ```bat
> claude mcp add foxreins -- node "%USERPROFILE%\foxreins\server\foxreins-server.js"
> ```
> You can use Foxreins from several Claude windows and Claude Code at the same time: the first
> server copy owns the Firefox connection and the others share it automatically.

### Step 5: Load the add-on into Firefox
1. In Firefox, type `about:debugging#/runtime/this-firefox` in the address bar and press Enter.
2. Click **Load Temporary Add-on...** and select `extension\manifest.json` in the Foxreins folder.
3. The Foxreins Settings page opens. Paste the secret from Step 3 into the empty box and click **Save**.
4. The box at the top should turn green: **Connected to the Claude server.** (The Claude app must
   be running.) The fingerprint under the box should match the one from Step 3.
5. Pin the orange Foxreins icon: click the puzzle-piece icon in the toolbar > gear next to Foxreins > *Pin to Toolbar*.

> **Temporary add-on:** Firefox removes temporary add-ons when it closes, so repeat Step 5
> (items 1-2 only) each time you start Firefox. Your secret, allowed sites and log are kept.
> See "Making it permanent" below to avoid this.

---

## Using it

Make sure Firefox has the add-on loaded and the Claude app is running. Start a conversation that
runs **on your computer** (not a Cloud session: Foxreins only works locally), check that
**foxreins** is switched on under **+ > Plugins**, then ask Claude, for example:

> Using Foxreins, open https://192.168.1.10, wait for me to log in, then tell me the firmware
> version and the network settings. Don't change anything.

What happens:
1. Claude opens the page. The tab gets an orange frame with **Claude is controlling this tab | STOP**.
2. At a login it can type the user name, then shows **Claude is waiting for you**. Type the
   password yourself and log in (or press **Done**).
3. Claude navigates the menus and reads what you asked for.
4. If you ask for a change, Claude first tells you in chat exactly what will change and waits for
   your OK. When it presses Apply/Save, the **"Claude wants to make a change"** window opens:
   check it and press **Allow once**, or **Deny**.

If a page shows *"Warning: Potential Security Risk Ahead"* for your own device, click
**Advanced...** then **Accept the Risk and Continue** yourself; Firefox remembers it for that device.

## Start, stop, allowed sites, the log

| I want to... | Do this |
|---|---|
| **Start** | Start the Claude app, start Firefox, load the add-on (Step 5 items 1-2). Toolbar icon shows **ON**. |
| **Stop Claude now** | Click **STOP** on the page, or the toolbar icon > **STOP Claude**, or press **Alt+Shift+X**. |
| **Let it continue after STOP** | Toolbar icon > **Resume** (or Settings page > Resume). |
| **Switch it off completely** | Remove the add-on at `about:debugging`, close Firefox, or quit the Claude app. |
| **Limit it to certain sites** | Toolbar icon > **Settings / allowed sites**, replace `*` with one site per line, **Save**. Examples: `192.168.1.10` (that address, any port), `https://192.168.1.20:8006` (exactly that), `192.168.1.*` (the whole 192.168.1.x network). |
| **See the audit log** | Toolbar icon > **Audit log** (with *Save as file...*), or `notepad "%USERPROFILE%\.foxreins\audit.log"` |
| **Change the secret** | `node "%USERPROFILE%\foxreins\server\foxreins-server.js" --new-secret`, restart the Claude app, paste the new secret in Settings. |

## Updating
Double-click **`update.cmd`** in the Foxreins folder (needs the Git install from Step 2), then
restart Claude (tray icon > Quit, start again). When the add-on reconnects and sees newer files,
Firefox reloads Foxreins by itself. Your secret, allowed sites and audit log are kept.

## Making it permanent (optional)
Normal Firefox only keeps add-ons that Mozilla has signed. Two free ways:
* **Self-distributed signing (recommended):** make a free account on addons.mozilla.org, create an
  API key, then run
  `npx web-ext sign --channel=unlisted --source-dir extension --api-key=... --api-secret=...`.
  You get a signed `.xpi` that is not published anywhere; drag it into Firefox to install it permanently.
* **Firefox Developer Edition or ESR** with `xpinstall.signatures.required` set to `false` in
  `about:config`. (This setting does nothing in normal Firefox.)

## Troubleshooting
* **Toolbar shows `!`**: no secret saved yet. Do Step 3 and Step 5.
* **"Not connected"**: the Claude app isn't running, or its config is wrong. In Claude: Settings >
  Developer: is *foxreins* running? If it shows an error, check the path in the config. If it says
  node can't be found, use `"command": "C:\\Program Files\\nodejs\\node.exe"`.
* **"Wrong shared secret"**: compare the fingerprint in Settings with the one from `--show-secret`.
  If they differ, paste the secret again. If they match, an old server copy is still running:
  quit Claude, run `netstat -ano | findstr :8765`, end that process with `taskkill /PID <number> /F`,
  and start Claude again.
* **"Port 8765 is held by a program that is not a compatible Foxreins server"**: an old Foxreins copy
  from before version 1.2 is still running. Quit Claude and Claude Code, run `update.cmd` (it ends
  all Foxreins copies), then start Claude again.
* **Foxreins is greyed out in Claude**: you're in a Cloud session. Start a conversation that runs on
  your computer.
* **Claude says it can't access the page**: there's probably a certificate warning in the tab.
  Accept it yourself.
* **A click does nothing on a site**: some web apps ignore simulated clicks. Ask Claude to try the
  element's ref, its text, or `browser_press_key` Enter/Space on it. You can always do that step by hand.

## Limits
* It works on normal web pages and frames. It **can't** drive canvas-based remote consoles
  (for example server KVM/remote-console windows, Java or .NET applets). Use those yourself.
* Screenshots show only the visible part of the tab.
* The change-confirm window recognises buttons by their wording and type (submit buttons, Apply,
  Save, OK, Reset, Reboot, Power, Delete...). It's a safety net, not a guarantee. The main rule is
  still that Claude asks you in chat first.

## Files
```
foxreins\
  server\foxreins-server.js   the local MCP server (no dependencies)
  extension\                  the Firefox add-on (Manifest V2)
    background.js             connection, allowed sites, STOP, confirmations, audit log
    content.js                clicking/typing/reading inside pages, password guard
    popup/options/log/confirm/wait .html/.js   the small windows you see
  update.cmd                  one-click updater
  RESEARCH.md                 what already exists for Firefox and why this was built
  LICENSE                     MIT license
```
Your secret and the server's audit log live in `%USERPROFILE%\.foxreins\`.

## License
MIT - see [LICENSE](LICENSE). Use at your own risk: it controls your browser.
