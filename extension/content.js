// Foxreins content script. Injected by background.js into every frame of a tab on an
// allowed site. It finds elements, clicks, types and reads the page. It never reads or
// writes password fields.
(() => {
  'use strict';
  if (window.__foxreinsLoaded) return;
  window.__foxreinsLoaded = true;

  // ------------------------------------------------------------ element refs
  const refToEl = new Map();      // "e12" -> WeakRef(element)
  const elToRef = new WeakMap();  // element -> "e12"
  let refCounter = 0;

  function refFor(el) {
    let r = elToRef.get(el);
    if (!r) { r = 'e' + (++refCounter); elToRef.set(el, r); }
    refToEl.set(r, new WeakRef(el));
    return r;
  }
  function elFor(ref) {
    const w = refToEl.get(ref);
    const el = w && w.deref();
    if (!el || !el.isConnected) throw new Error('Element ' + ref + ' is gone (the page changed). Take a new browser_snapshot.');
    return el;
  }

  // ------------------------------------------------------------ helpers
  const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
  const clip = (s, n) => { s = norm(s); return s.length > n ? s.slice(0, n - 1) + '…' : s; };

  function isVisible(el) {
    if (!el.getClientRects().length) return false;
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.visibility !== 'collapse' && cs.display !== 'none' && parseFloat(cs.opacity) > 0.01;
  }
  function isOffscreen(el) {
    const r = el.getBoundingClientRect();
    return r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth;
  }

  // Our own UI lives in shadow roots attached to these hosts; never act on them.
  const ourHosts = new Set();
  const isOurs = (el) => { for (const h of ourHosts) if (h === el || h.contains(el)) return true; return false; };

  function labelText(el) {
    const doc = el.ownerDocument;
    const lb = el.getAttribute('aria-labelledby');
    if (lb) {
      const t = lb.split(/\s+/).map((id) => { const x = doc.getElementById(id); return x ? x.innerText || x.textContent : ''; }).join(' ');
      if (norm(t)) return t;
    }
    const al = el.getAttribute('aria-label'); if (norm(al)) return al;
    if (el.id) {
      try { const l = doc.querySelector('label[for="' + CSS.escape(el.id) + '"]'); if (l && norm(l.innerText)) return l.innerText; } catch (_) { /* */ }
    }
    const wrap = el.closest('label'); if (wrap && norm(wrap.innerText)) return wrap.innerText;
    return '';
  }
  function nameOf(el) {
    const tag = el.tagName;
    const lt = labelText(el); if (norm(lt)) return lt;
    if (tag === 'INPUT' && /^(button|submit|reset)$/i.test(el.type)) return el.value || el.type;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
      return el.placeholder || el.title || el.name || el.id || '';
    }
    if (tag === 'IMG') return el.alt || el.title || '';
    const t = el.innerText || el.textContent || '';
    if (norm(t)) return t;
    const img = el.querySelector && el.querySelector('img[alt]');
    return el.title || (img && img.alt) || el.getAttribute('value') || '';
  }

  // ------------------------------------------------------------ password guard
  const SECRET_WORDS = /pass|pwd|secret|otp|totp|2fa|mfa|token|(^|[^a-z])pin([^a-z]|$)|community/i;
  function isSensitive(el) {
    if (!el || el.nodeType !== 1) return false;
    if (el.tagName === 'INPUT' && String(el.type).toLowerCase() === 'password') return true;
    const ac = String(el.getAttribute('autocomplete') || '');
    if (/password|one-time-code/i.test(ac)) return true;
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable) {
      const hints = [el.name, el.id, el.getAttribute('aria-label'), el.placeholder, labelText(el)].join(' ');
      if (SECRET_WORDS.test(hints)) return true;
    }
    return false;
  }
  const PW_REFUSAL = 'Refused: this looks like a password/secret field. Foxreins never types passwords. ' +
    'Call browser_wait_for_user and ask the user to type it themselves.';

  // ------------------------------------------------------------ change guard
  // Does clicking this look like it would save/apply/change something on the device?
  const RISKY = /\b(apply|save|submit|ok|okay|confirm|yes|update|upgrade|flash|install|uninstall|delete|remove|erase|clear|reset|reboot|restart|shut ?down|power|press|hold|boot|commit|write|activate|deactivate|enable|disable|add|create|import|upload|restore|format|wipe|change|set|eject|mount|unmount|start|stop|kill|disconnect|generate|renew|revoke|accept|finish|send|test|run|execute|load|default|defaults|factory)\b/i;
  const LOGIN = /^(log ?in|log ?on|sign ?in|login|continue)$/i;
  function riskOf(el) {
    const label = clip(nameOf(el), 80);
    if (LOGIN.test(norm(label))) return null;
    const a = el.closest('a[href]');
    if (a) {
      const href = a.getAttribute('href') || '';
      if (href && !/^\s*(javascript:|#)/i.test(href)) return null; // plain navigation link
    }
    const isSubmit = (el.tagName === 'BUTTON' && (el.getAttribute('type') || 'submit').toLowerCase() === 'submit' && el.form) ||
      (el.tagName === 'INPUT' && /^(submit|image)$/i.test(el.type));
    if (isSubmit) return label || 'Submit';
    if (RISKY.test(label)) return label;
    const v = el.getAttribute('value'); if (v && RISKY.test(v)) return v;
    return null;
  }

  // ------------------------------------------------------------ snapshot
  const INTERACTIVE = 'a[href],button,input:not([type=hidden]),select,textarea,summary,[contenteditable=""],[contenteditable=true],' +
    '[role=button],[role=link],[role=menuitem],[role=menuitemcheckbox],[role=menuitemradio],[role=tab],[role=checkbox],' +
    '[role=radio],[role=switch],[role=option],[role=combobox],[role=textbox],[role=treeitem],[role=gridcell],[onclick],[tabindex]:not([tabindex="-1"])';

  function roleOf(el) {
    const r = el.getAttribute('role'); if (r) return r;
    const t = el.tagName;
    if (t === 'A') return 'link';
    if (t === 'BUTTON' || t === 'SUMMARY') return 'button';
    if (t === 'SELECT') return el.multiple ? 'listbox' : 'combobox';
    if (t === 'TEXTAREA') return 'textbox';
    if (t === 'INPUT') {
      const ty = String(el.type).toLowerCase();
      if (ty === 'password') return 'password';
      if (/^(button|submit|reset|image)$/.test(ty)) return 'button';
      if (ty === 'checkbox' || ty === 'radio') return ty;
      if (ty === 'file') return 'file-input';
      if (ty === 'range') return 'slider';
      return 'textbox';
    }
    if (el.isContentEditable) return 'textbox';
    if (/^H[1-6]$/.test(t)) return 'heading';
    if (t === 'IFRAME' || t === 'FRAME') return 'frame';
    return 'clickable';
  }

  function describe(el) {
    const role = roleOf(el);
    const parts = ['[' + refFor(el) + ']', role];
    const name = clip(nameOf(el), 100);
    if (name) parts.push(JSON.stringify(name));
    if (role === 'password' || (role === 'textbox' && isSensitive(el))) {
      parts.push(el.value ? '(filled in - value hidden)' : '(empty - the USER must type this)');
    } else if (role === 'textbox' && 'value' in el) {
      parts.push('= ' + JSON.stringify(clip(el.value, 120)));
    } else if (el.tagName === 'SELECT') {
      const sel = el.selectedOptions && el.selectedOptions[0];
      parts.push('= ' + JSON.stringify(sel ? clip(sel.text, 60) : ''));
      const opts = Array.from(el.options).slice(0, 20).map((o) => clip(o.text, 40));
      parts.push('options: ' + opts.join(' | ') + (el.options.length > 20 ? ' | …(' + el.options.length + ')' : ''));
    } else if (role === 'checkbox' || role === 'radio' || role === 'switch') {
      const c = 'checked' in el ? el.checked : el.getAttribute('aria-checked') === 'true';
      parts.push(c ? '[x]' : '[ ]');
    } else if (role === 'tab' || role === 'option' || role === 'treeitem') {
      if (el.getAttribute('aria-selected') === 'true') parts.push('(selected)');
    }
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') parts.push('(disabled)');
    if (isOffscreen(el)) parts.push('(off-screen)');
    return parts.join(' ');
  }

  function walk(root, out, max) {
    // Depth-first over light DOM and open shadow roots, in document order.
    const stack = [root];
    let seen = 0;
    while (stack.length && out.length < max && seen < 20000) {
      const node = stack.pop();
      seen++;
      if (node.nodeType === 1) {
        const el = node;
        if (isOurs(el)) continue;
        const tag = el.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'NOSCRIPT' || tag === 'TEMPLATE') continue;
        if (/^H[1-6]$/.test(tag) && isVisible(el)) {
          const t = clip(el.innerText, 100); if (t) out.push('#'.repeat(+tag[1]) + ' ' + t);
        } else if (tag === 'IFRAME' || tag === 'FRAME') {
          let fid = null; try { fid = browser.runtime.getFrameId(el); } catch (_) { /* */ }
          out.push('[frame' + (fid != null ? ' f' + fid : '') + '] ' + clip(el.getAttribute('name') || el.title || el.src, 80) + ' (contents listed separately)');
        } else if (el.matches(INTERACTIVE) && isVisible(el)) {
          out.push(describe(el));
        } else if (!el.matches(INTERACTIVE) && el.children.length === 0 && isVisible(el)) {
          // div/span based UIs: a leaf with a pointer cursor is probably clickable
          const cs = getComputedStyle(el);
          if (cs.cursor === 'pointer' && norm(el.innerText) && getComputedStyle(el.parentElement || el).cursor !== 'pointer') out.push(describe(el));
        }
        const kids = [];
        if (el.shadowRoot) kids.push(...el.shadowRoot.children);
        kids.push(...el.children);
        for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
      } else if (node.nodeType === 9 || node.nodeType === 11) {
        const kids = node.children; for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
      }
    }
  }

  function snapshot(max) {
    const out = [];
    if (!document.body) return { lines: [], title: document.title };
    walk(document.body, out, max || 400);
    return { lines: out, title: document.title, url: location.href, truncated: out.length >= (max || 400) };
  }

  function readText() {
    if (!document.body) return '';
    // innerText never contains input values, so passwords cannot leak through here.
    const clone = [];
    const walkText = (root) => {
      clone.push(root.innerText || '');
      root.querySelectorAll('*').forEach((el) => { if (el.shadowRoot) clone.push(el.shadowRoot.textContent || ''); });
    };
    walkText(document.body);
    return clone.join('\n').replace(/\n{3,}/g, '\n\n').trim();
  }

  // ------------------------------------------------------------ finding by text
  function findByText(text) {
    const want = norm(text).toLowerCase();
    if (!want) throw new Error('No ref or text given.');
    const cands = [];
    const all = [];
    const collect = (root) => {
      root.querySelectorAll('*').forEach((el) => { all.push(el); if (el.shadowRoot) collect(el.shadowRoot); });
    };
    collect(document);
    for (const el of all) {
      if (isOurs(el) || !isVisible(el)) continue;
      const n = norm(nameOf(el)).toLowerCase();
      if (!n) continue;
      const interactive = el.matches(INTERACTIVE);
      let score = 0;
      if (n === want) score = interactive ? 100 : 60;
      else if (n.includes(want) && n.length < want.length + 40) score = interactive ? 50 : 20;
      if (score) cands.push({ el, score, area: el.getBoundingClientRect().width * el.getBoundingClientRect().height });
    }
    if (!cands.length) return null;
    cands.sort((a, b) => b.score - a.score || a.area - b.area);
    return cands[0].el;
  }

  function resolveTarget(a) {
    if (a.ref) return elFor(a.ref);
    if (a.text) {
      const el = findByText(a.text);
      if (!el) throw new Error('No visible element with text "' + a.text + '" in this frame.');
      return el;
    }
    throw new Error('Give a ref (from browser_snapshot), text, or x/y coordinates.');
  }

  // ------------------------------------------------------------ actions
  function flash(el) {
    try {
      const prev = el.style.outline; const prevOff = el.style.outlineOffset;
      el.style.outline = '3px solid #ff6a00'; el.style.outlineOffset = '2px';
      setTimeout(() => { el.style.outline = prev; el.style.outlineOffset = prevOff; }, 700);
    } catch (_) { /* */ }
  }
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  function mouseSequence(el, x, y) {
    const r = el.getBoundingClientRect();
    const cx = x != null ? x : r.left + r.width / 2;
    const cy = y != null ? y : r.top + r.height / 2;
    const opts = { bubbles: true, cancelable: true, composed: true, clientX: cx, clientY: cy, button: 0 };
    el.dispatchEvent(new PointerEvent('pointerover', opts));
    el.dispatchEvent(new MouseEvent('mouseover', opts));
    el.dispatchEvent(new PointerEvent('pointerdown', { ...opts, buttons: 1 }));
    el.dispatchEvent(new MouseEvent('mousedown', { ...opts, buttons: 1 }));
    if (typeof el.focus === 'function') try { el.focus({ preventScroll: true }); } catch (_) { /* */ }
    el.dispatchEvent(new PointerEvent('pointerup', opts));
    el.dispatchEvent(new MouseEvent('mouseup', opts));
    if (typeof el.click === 'function') el.click(); // fires a real "click" event incl. default action
    else el.dispatchEvent(new MouseEvent('click', opts));
  }

  async function doClick(a) {
    let el; let px = null; let py = null;
    if (a.x != null && a.y != null && !a.ref && !a.text) {
      px = a.x; py = a.y;
      el = document.elementFromPoint(px, py);
      if (!el) throw new Error('Nothing at ' + px + ',' + py + '.');
      if (el.tagName === 'IFRAME' || el.tagName === 'FRAME') {
        const r = el.getBoundingClientRect();
        return { forward: { frameId: browser.runtime.getFrameId(el), x: px - r.left, y: py - r.top } };
      }
      // descend into open shadow roots
      while (el.shadowRoot) { const inner = el.shadowRoot.elementFromPoint(px, py); if (!inner || inner === el) break; el = inner; }
    } else {
      el = resolveTarget(a);
    }
    if (isOurs(el)) throw new Error('That is part of the Foxreins controls; only the user can press those.');
    const risk = riskOf(el);
    if (risk && !a.confirmed) return { needsConfirm: true, label: risk, desc: describe(el) };
    el.scrollIntoView({ block: 'center', inline: 'center', behavior: 'instant' });
    flash(el);
    await sleep(250);
    mouseSequence(el, px, py);
    return { ok: true, text: 'Clicked ' + describe(el) };
  }

  function setNativeValue(el, value) {
    const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value').set;
    setter.call(el, value);
  }
  function key(el, type, k) {
    el.dispatchEvent(new KeyboardEvent(type, { key: k, code: k.length === 1 ? 'Key' + k.toUpperCase() : k, bubbles: true, cancelable: true, composed: true }));
  }

  async function doType(a) {
    const el = resolveTarget(a);
    if (isSensitive(el)) throw new Error(PW_REFUSAL);
    const isField = el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && !/^(button|submit|reset|checkbox|radio|file|image|range|color)$/i.test(el.type));
    if (!isField && !el.isContentEditable) throw new Error('That element is not a text field: ' + describe(el));
    if (el.disabled || el.readOnly) throw new Error('That field is disabled/read-only.');
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    flash(el);
    el.focus();
    const value = String(a.value);
    if (el.isContentEditable) {
      if (a.clear !== false) { document.execCommand('selectAll'); document.execCommand('delete'); }
      document.execCommand('insertText', false, value);
    } else {
      let cur = a.clear === false ? el.value : '';
      if (a.clear !== false) { setNativeValue(el, ''); el.dispatchEvent(new Event('input', { bubbles: true })); }
      for (const ch of value) {
        key(el, 'keydown', ch); key(el, 'keypress', ch);
        cur += ch; setNativeValue(el, cur);
        el.dispatchEvent(new InputEvent('input', { bubbles: true, data: ch, inputType: 'insertText' }));
        key(el, 'keyup', ch);
      }
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
    return { ok: true, text: 'Typed into ' + describe(el) };
  }

  async function doSelect(a) {
    const el = resolveTarget(a);
    if (el.tagName !== 'SELECT') throw new Error('Not a <select> dropdown: ' + describe(el) + '. For custom dropdowns, click it, take a snapshot, then click the option.');
    const want = norm(a.option).toLowerCase();
    const opts = Array.from(el.options);
    const o = opts.find((x) => norm(x.text).toLowerCase() === want) || opts.find((x) => String(x.value).toLowerCase() === want) ||
      opts.find((x) => norm(x.text).toLowerCase().includes(want));
    if (!o) throw new Error('No option "' + a.option + '". Options: ' + opts.map((x) => norm(x.text)).join(' | '));
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    flash(el);
    el.focus();
    o.selected = true;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return { ok: true, text: 'Selected "' + norm(o.text) + '" in ' + describe(el) };
  }

  async function doCheck(a) {
    const el = resolveTarget(a);
    const cur = 'checked' in el ? el.checked : el.getAttribute('aria-checked') === 'true';
    if (cur === !!a.checked) return { ok: true, text: 'Already ' + (cur ? 'checked' : 'unchecked') + ': ' + describe(el) };
    el.scrollIntoView({ block: 'center', behavior: 'instant' });
    flash(el);
    await sleep(200);
    mouseSequence(el);
    return { ok: true, text: 'Now: ' + describe(el) };
  }

  function focusables() {
    return Array.from(document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,[tabindex]:not([tabindex="-1"])'))
      .filter((e) => !e.disabled && isVisible(e) && !isOurs(e));
  }

  async function doKey(a) {
    let el = a.ref ? elFor(a.ref) : (document.activeElement || document.body);
    if (a.ref) el.focus();
    if (isSensitive(el)) throw new Error('Refused: the focused field is a password/secret field. Let the user handle it with browser_wait_for_user.');
    const k = String(a.key);
    const map = { enter: 'Enter', return: 'Enter', esc: 'Escape', escape: 'Escape', tab: 'Tab', space: ' ', ' ': ' ', backspace: 'Backspace',
      up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight', arrowup: 'ArrowUp', arrowdown: 'ArrowDown',
      arrowleft: 'ArrowLeft', arrowright: 'ArrowRight', pageup: 'PageUp', pagedown: 'PageDown', home: 'Home', end: 'End' };
    const K = map[k.toLowerCase()];
    if (!K) throw new Error('Unsupported key "' + k + '".');
    const form = el.form || (el.closest && el.closest('form'));
    if (K === 'Enter' && form && el.tagName !== 'TEXTAREA') {
      const isLogin = !!form.querySelector('input[type=password]');
      if (!isLogin && !a.confirmed) return { needsConfirm: true, label: 'Submit form (Enter key)', desc: describe(el) };
    }
    const ev = new KeyboardEvent('keydown', { key: K, code: K === ' ' ? 'Space' : K, bubbles: true, cancelable: true, composed: true });
    const notPrevented = el.dispatchEvent(ev);
    if (K.length === 1 || K === 'Enter') el.dispatchEvent(new KeyboardEvent('keypress', { key: K, bubbles: true, cancelable: true }));
    el.dispatchEvent(new KeyboardEvent('keyup', { key: K, bubbles: true, cancelable: true }));
    if (notPrevented) {
      if (K === 'Enter' && form && el.tagName !== 'TEXTAREA') {
        if (typeof form.requestSubmit === 'function') form.requestSubmit(); else form.submit();
      } else if (K === 'Enter' && (el.tagName === 'A' || el.tagName === 'BUTTON')) {
        el.click();
      } else if (K === ' ' && (el.tagName === 'BUTTON' || (el.tagName === 'INPUT' && /checkbox|radio|button/i.test(el.type)))) {
        el.click();
      } else if (K === 'Tab') {
        const f = focusables(); const i = f.indexOf(el); const nx = f[(i + 1) % f.length]; if (nx) nx.focus();
      } else if (K === 'Backspace' && 'value' in el && el.tagName !== 'SELECT') {
        setNativeValue(el, el.value.slice(0, -1)); el.dispatchEvent(new Event('input', { bubbles: true }));
      } else if (/^(PageUp|PageDown|Home|End)$/.test(K) && (el === document.body || el === document.documentElement)) {
        window.scrollBy(0, K === 'PageDown' ? innerHeight * 0.8 : K === 'PageUp' ? -innerHeight * 0.8 : K === 'End' ? 1e7 : -1e7);
      }
    }
    return { ok: true, text: 'Pressed ' + (K === ' ' ? 'Space' : K) + (el && el !== document.body ? ' on ' + describe(el) : '') };
  }

  async function doScroll(a) {
    if (a.ref) { const el = elFor(a.ref); el.scrollIntoView({ block: 'center', behavior: 'instant' }); flash(el); return { ok: true, text: 'Scrolled to ' + describe(el) }; }
    const se = document.scrollingElement || document.documentElement;
    if (se.scrollHeight <= innerHeight + 2) return { ok: true, skipped: true };
    const d = String(a.direction || 'down').toLowerCase();
    if (d === 'top') window.scrollTo(0, 0);
    else if (d === 'bottom') window.scrollTo(0, se.scrollHeight);
    else window.scrollBy(0, (d === 'up' ? -1 : 1) * innerHeight * 0.8);
    return { ok: true, text: 'Scrolled ' + d + ' (now at ' + Math.round(scrollY) + ' of ' + Math.round(se.scrollHeight - innerHeight) + 'px)' };
  }

  function hasText(t) {
    const want = norm(t).toLowerCase();
    return norm(readText()).toLowerCase().includes(want);
  }

  // ------------------------------------------------------------ on-page UI (top frame only)
  function makeHost(z) {
    const host = document.createElement('foxreins-ui');
    host.style.cssText = 'all:initial;position:fixed;z-index:' + z + ';';
    const root = host.attachShadow({ mode: 'closed' });
    ourHosts.add(host);
    (document.body || document.documentElement).appendChild(host);
    return { host, root };
  }

  let indicator = null;
  function setIndicator(on, stopped) {
    if (window !== window.top) return;
    if (!on) { if (indicator) { indicator.host.remove(); ourHosts.delete(indicator.host); indicator = null; } return; }
    if (!indicator) {
      indicator = makeHost(2147483646);
      indicator.host.style.cssText += 'inset:0;pointer-events:none;';
      indicator.root.innerHTML = `
        <style>
          .frame{position:fixed;inset:0;border:4px solid #ff6a00;pointer-events:none;box-sizing:border-box}
          .bar{position:fixed;top:8px;right:8px;pointer-events:auto;display:flex;gap:8px;align-items:center;
               background:#1f1f1f;color:#fff;font:600 13px system-ui,sans-serif;padding:6px 8px 6px 12px;border-radius:20px;
               box-shadow:0 2px 10px rgba(0,0,0,.4)}
          .dot{width:9px;height:9px;border-radius:50%;background:#ff6a00;animation:p 1.2s infinite}
          @keyframes p{50%{opacity:.3}}
          button{all:unset;background:#d70022;color:#fff;font:700 12px system-ui,sans-serif;padding:4px 12px;border-radius:14px;cursor:pointer}
          button:hover{background:#a4001a}
          .stopped .frame{border-color:#d70022}.stopped .dot{background:#d70022;animation:none}
        </style>
        <div class="wrap"><div class="frame"></div>
        <div class="bar"><span class="dot"></span><span class="msg">Claude is controlling this tab</span><button title="Stop Claude immediately">STOP</button></div></div>`;
      indicator.root.querySelector('button').addEventListener('click', (e) => {
        if (!e.isTrusted) return; // only a real human click counts
        browser.runtime.sendMessage({ type: 'userStop' });
      });
    }
    indicator.root.querySelector('.wrap').classList.toggle('stopped', !!stopped);
    indicator.root.querySelector('.msg').textContent = stopped ? 'Claude stopped (resume from the Foxreins toolbar icon)' : 'Claude is controlling this tab';
    indicator.root.querySelector('button').style.display = stopped ? 'none' : '';
  }

  let waitBox = null;
  function waitForUser(message) {
    if (window !== window.top) throw new Error('waitForUser must run in top frame');
    if (waitBox) { waitBox.host.remove(); ourHosts.delete(waitBox.host); if (waitBox.cancel) waitBox.cancel(); }
    waitBox = makeHost(2147483647);
    waitBox.host.style.cssText += 'left:50%;bottom:24px;transform:translateX(-50%);';
    waitBox.root.innerHTML = `
      <style>
        .box{background:#fff;color:#111;border:3px solid #ff6a00;border-radius:12px;padding:14px 16px;max-width:460px;
             font:14px/1.4 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.35)}
        b{display:block;margin-bottom:6px;color:#b34a00}
        .row{display:flex;gap:8px;justify-content:flex-end;margin-top:10px}
        button{all:unset;font:600 13px system-ui,sans-serif;padding:6px 14px;border-radius:8px;cursor:pointer}
        .done{background:#0060df;color:#fff}.cancel{background:#e0e0e6;color:#111}
      </style>
      <div class="box"><b>Claude is waiting for you</b><div class="m"></div>
      <div class="row"><button class="cancel">Cancel</button><button class="done">Done</button></div></div>`;
    waitBox.root.querySelector('.m').textContent = message;
    return new Promise((resolve) => {
      waitBox.cancel = () => resolve({ ok: true, text: 'Waiting was cancelled.' });
      const finish = (done) => (e) => {
        if (!e.isTrusted) return;
        waitBox.host.remove(); ourHosts.delete(waitBox.host); waitBox = null;
        resolve({ ok: true, text: done ? 'The user pressed Done.' : 'The user pressed Cancel.' });
      };
      waitBox.root.querySelector('.done').addEventListener('click', finish(true));
      waitBox.root.querySelector('.cancel').addEventListener('click', finish(false));
    });
  }

  // ------------------------------------------------------------ message handler
  browser.runtime.onMessage.addListener((msg) => {
    if (!msg || !msg.foxreins) return undefined;
    const run = async () => {
      switch (msg.cmd) {
        case 'ping': return { ok: true, url: location.href, top: window === window.top };
        case 'snapshot': return { ok: true, ...snapshot(msg.max) };
        case 'readText': return { ok: true, text: readText(), title: document.title };
        case 'hasText': return { ok: true, found: hasText(msg.text) };
        case 'click': return doClick(msg.args);
        case 'type': return doType(msg.args);
        case 'select': return doSelect(msg.args);
        case 'check': return doCheck(msg.args);
        case 'key': return doKey(msg.args);
        case 'scroll': return doScroll(msg.args);
        case 'canFind': {
          try { return { ok: true, found: !!(msg.args.ref ? elFor(msg.args.ref) : findByText(msg.args.text)) }; } catch (_) { return { ok: true, found: false }; }
        }
        case 'indicator': setIndicator(msg.on, msg.stopped); return { ok: true };
        case 'waitForUser': return waitForUser(msg.message);
        case 'cancelWait': if (waitBox) { waitBox.host.remove(); ourHosts.delete(waitBox.host); if (waitBox.cancel) waitBox.cancel(); waitBox = null; } return { ok: true };
        case 'dpr': return { ok: true, dpr: window.devicePixelRatio, w: innerWidth, h: innerHeight };
        default: throw new Error('Unknown command ' + msg.cmd);
      }
    };
    return run().catch((e) => ({ ok: false, error: String(e && e.message || e) }));
  });
})();
