async function load() {
  const s = await browser.runtime.sendMessage({ type: 'getSettings' });
  const box = document.getElementById('secret');
  box.value = '';
  box.placeholder = s.hasSecret ? 'A secret is saved. Paste a new one here to replace it.' : 'paste the secret here';
  document.getElementById('allowlist').value = s.allowlist.join('\n');
  document.getElementById('port').value = s.port;
}
async function status() {
  const s = await browser.runtime.sendMessage({ type: 'getStatus' });
  const el = document.getElementById('status');
  if (s.stopped) {
    el.innerHTML = '<span class="bad">STOPPED.</span> Claude cannot do anything. <button id="resume" class="primary">Resume</button>';
    el.querySelector('#resume').onclick = async () => { await browser.runtime.sendMessage({ type: 'resume' }); status(); };
  }
  else if (s.connected) el.innerHTML = '<span class="ok">Connected to the Claude server.</span>';
  else { el.innerHTML = '<span class="bad">Not connected.</span> <span class="muted"></span>'; el.querySelector('.muted').textContent = s.lastError || ''; }
  document.getElementById('fp').textContent = s.fingerprint ? 'Saved secret fingerprint: ' + s.fingerprint +
    ' (the server shows its own with --show-secret; they must match)' : 'No secret saved yet.';
}
document.getElementById('save').onclick = async () => {
  await browser.runtime.sendMessage({
    type: 'saveSettings',
    secret: document.getElementById('secret').value,
    port: document.getElementById('port').value,
    allowlist: document.getElementById('allowlist').value.split('\n'),
  });
  document.getElementById('saved').textContent = 'Saved.';
  setTimeout(() => { document.getElementById('saved').textContent = ''; }, 2500);
  load();
};
load(); status(); setInterval(status, 1500);
