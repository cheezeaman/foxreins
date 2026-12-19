const id = parseInt(new URLSearchParams(location.search).get('id'), 10);
(async () => {
  const d = await browser.runtime.sendMessage({ type: 'getConfirm', id });
  if (!d) { document.body.textContent = 'This request has expired.'; return; }
  document.getElementById('label').textContent = d.label;
  document.getElementById('site').textContent = d.site;
  document.getElementById('title').textContent = '(' + d.title + ')';
  document.getElementById('reason').textContent = d.reason;
  document.getElementById('element').textContent = d.element;
})();
const answer = (allow) => (e) => { if (!e.isTrusted) return; browser.runtime.sendMessage({ type: 'confirmAnswer', id, allow }); };
document.getElementById('allow').addEventListener('click', answer(true));
document.getElementById('deny').addEventListener('click', answer(false));
