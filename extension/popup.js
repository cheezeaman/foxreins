async function refresh() {
  const s = await browser.runtime.sendMessage({ type: 'getStatus' });
  const el = document.getElementById('status');
  if (s.stopped) el.innerHTML = '<p class="bad">STOPPED. Claude cannot do anything until you press Resume.</p>';
  else if (s.connected) el.innerHTML = '<p class="ok">Connected. Claude can control allowed sites.</p>';
  else el.innerHTML = '<p class="bad">Not connected.</p><p class="muted"></p>';
  if (!s.connected && !s.stopped) el.querySelector('.muted').textContent = s.lastError || '';
  document.getElementById('stop').hidden = s.stopped;
  document.getElementById('resume').hidden = !s.stopped;
}
document.getElementById('stop').onclick = async () => { await browser.runtime.sendMessage({ type: 'userStop' }); refresh(); };
document.getElementById('resume').onclick = async () => { await browser.runtime.sendMessage({ type: 'resume' }); refresh(); };
document.getElementById('settings').onclick = () => { browser.runtime.openOptionsPage(); window.close(); };
document.getElementById('log').onclick = () => { browser.tabs.create({ url: 'log.html' }); window.close(); };
refresh(); setInterval(refresh, 1500);
