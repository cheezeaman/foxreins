const id = parseInt(new URLSearchParams(location.search).get('id'), 10);
browser.runtime.sendMessage({ type: 'getWait', id }).then((m) => { document.getElementById('msg').textContent = m || 'This request has expired.'; });
const answer = (done) => (e) => { if (!e.isTrusted) return; browser.runtime.sendMessage({ type: 'waitAnswer', id, done }); };
document.getElementById('done').addEventListener('click', answer(true));
document.getElementById('cancel').addEventListener('click', answer(false));
