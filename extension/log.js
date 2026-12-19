let data = [];
function cell(tr, text) { const td = document.createElement('td'); td.textContent = text; tr.appendChild(td); }
async function load() {
  data = await browser.runtime.sendMessage({ type: 'getAudit' });
  const tb = document.getElementById('rows'); tb.textContent = '';
  for (const e of data.slice().reverse()) {
    const tr = document.createElement('tr');
    if (e.ok === false || /denied|STOP/.test(e.event)) tr.className = 'err';
    else if (/confirm|waiting/.test(e.event)) tr.className = 'warn';
    cell(tr, new Date(e.t).toLocaleString());
    cell(tr, e.event === 'action' ? e.tool : e.event + (e.tool ? ' (' + e.tool + ')' : ''));
    cell(tr, e.site || '');
    const d = { ...e }; for (const k of ['t', 'event', 'tool', 'site', 'ok', 'result', 'ms']) delete d[k];
    cell(tr, Object.keys(d).length ? JSON.stringify(d.args || d) : '');
    cell(tr, e.ok === undefined ? '' : (e.ok ? 'ok: ' : 'ERROR: ') + (e.result || ''));
    tb.appendChild(tr);
  }
}
document.getElementById('refresh').onclick = load;
document.getElementById('clear').onclick = async () => { if (confirm('Clear the audit log in Firefox? (The server file is kept.)')) { await browser.runtime.sendMessage({ type: 'clearAudit' }); load(); } };
document.getElementById('export').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
  a.download = 'foxreins-audit-' + new Date().toISOString().slice(0, 10) + '.json'; a.click();
};
load();
