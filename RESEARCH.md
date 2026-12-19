# Research: Firefox options that already exist (checked December 2026)

What I checked: each project's README, its npm release date and how it connects.
None of these was installed for this comparison.

| Project | Open source | Maintained | Click / type / submit | Your real Firefox? | How it connects | Security model | Missing compared with Foxreins |
|---|---|---|---|---|---|---|---|
| **Mozilla Firefox MCP** (`@mozilla/firefox-mcp`, formerly `firefox-devtools-mcp`) | Yes (MIT/Apache) | Yes, official Mozilla, v0.11.2 on 4 Dec 2026 | Yes: `click_by_uid`, `fill_by_uid`, `fill_form_by_uid`, `press_key`, screenshots | Uses your installed Firefox (153+). It launches its own profile, or attaches to one you start with `--marionette --remote-debugging-port`. Can use a dedicated profile (`-P firefox-mcp`). | No add-on. Talks WebDriver BiDi + Marionette (Selenium/geckodriver) on localhost. | Recommends a dedicated profile. `--accept-insecure-certs` is opt-in. Tool presets (`slim` drops JavaScript eval). | No site allowlist, no password guard, no in-browser STOP button or change confirmation, no audit log. Marionette has no password, so any program on the PC can drive it while it's on. The browser shows its own "under remote control" stripes/robot icon. |
| **Playwright MCP** (Microsoft) `--browser firefox` | Yes | Yes | Yes, very good | **No.** It uses Playwright's own patched Firefox build, not your installed Firefox. Its "extension mode" (attach to your browser) is Chromium-only. | Launches its browser itself | Can keep a profile folder (`--user-data-dir`) | Not your Firefox; no allowlist, password guard or confirmations. |
| **Selenium / geckodriver MCPs** (e.g. `mcp-server-webdriver`) | Yes | Small hobby projects | Yes | Launches Firefox via geckodriver (separate session) | geckodriver | Minimal | Same gaps as above. `mcp-selenium` (Angie Jones) is Chrome only. |
| **FoxPilot** (`foxpilot-mcp`, AMO add-on) | Yes (MIT) | Very active, v1.0.39 on 12 Dec 2026 | Yes, in opt-in "Automation Mode" (click, fill, type, keys, JavaScript eval, screenshots) | Yes: add-on in your Firefox | Add-on <-> local broker on 127.0.0.1:8089. Zero-config pairing by Origin; secret optional. Optional remote relay. | Per-domain consent for reading, audit log, tool toggles. | No password guard, no change confirmation, no STOP indicator. Pairing has no secret by default. Big surface: remote relay, JavaScript eval, feedback tool. Appears to be derived from browser-control-mcp. |
| **Foxhand** (formerly WebMCP Controller, AMO add-on) | Yes (MPL-2.0) | Active, v0.6.3 | Yes (click, type, fill, select, keys, eval, drag, upload) | Yes: add-on in your Firefox | Add-on <-> helper app via native messaging; MCP over HTTP on localhost:8901 with a bearer token | Token, visible AI cursor, page text marked untrusted | No allowlist, password guard or change confirmation. Also gives Claude cookies, storage, bookmarks, history and JavaScript eval. |
| **Blueprint MCP** (Rails Blueprint) | Yes (Apache-2.0) | Active, v1.9.24 | Yes (`browser_interact`, `browser_fill_form`) | Yes: add-on (Chrome, Firefox, Opera) | WebSocket on localhost:5555. Paid "PRO" cloud relay with OAuth. | Localhost by default, **no shared secret** on the local socket | Freemium/cloud model, no auth locally, no guards. |
| **MCP Browser Kit** | Yes (MIT) | Moderate | Yes | Yes: add-on (M2 build for Firefox) | Local ports 21082 and 2769-2799 | README: "currently lacks authentication" | No auth. |
| **Browser Control MCP** (eyalzh) | Yes | Yes | **No**: read-only by design | Yes | Localhost + secret | Good | Can't click or type. |

## Conclusion

Several tools can click and type in Firefox today. **Mozilla's Firefox MCP** is the most trustworthy
general-purpose one, and **FoxPilot** or **Foxhand** are the closest add-on-based ones. None of them
enforces these safety rules *inside the browser*: allowlist, never type passwords, a separate Allow window
before changes, a visible STOP, and an audit log. They also bring large extra surfaces that admin work doesn't
need (JavaScript eval, cookies, remote relays, cloud tiers).

So **Foxreins** was built: about 1,700 lines with no dependencies that you can read in full. It has
only the tools needed for admin pages, and every rule above is enforced by the add-on itself, not
only by instructions to the AI.

If you want an alternative: Mozilla's Firefox MCP with a dedicated profile and
`--tool-preset slim` is a reasonable fallback, but it has none of the guards above.

## Sources
- Mozilla Firefox MCP README: https://raw.githubusercontent.com/mozilla/firefox-devtools-mcp/main/README.md
- Mozilla docs: https://firefox-source-docs.mozilla.org/ai-agent-tools/firefox-devtools-mcp.html
- Playwright MCP options: https://playwright.dev/mcp/configuration/options
- FoxPilot: https://addons.mozilla.org/en-US/firefox/addon/foxpilot/ (README: github.com/balakumardev/foxpilot)
- Foxhand / WebMCP Controller: https://addons.mozilla.org/en-CA/firefox/addon/webmcp-controller/ (github.com/hamb1y/webmcp-controller)
- Blueprint MCP: https://addons.mozilla.org/fr/firefox/addon/blueprint-mcp-for-firefox (github.com/railsblueprint/blueprint-mcp)
- MCP Browser Kit: https://addons.mozilla.org/firefox/addon/mcp-browserkit-m2/ (github.com/ndthanhdev/mcp-browser-kit)
- mcp-server-webdriver: https://glama.ai/mcp/servers/VitexSoftware/mcp-server-webdriver
- mcp-selenium: https://glama.ai/mcp/servers/angiejones/mcp-selenium
