// popup.js
const H_KEY = 'highlights_v1';
const KEY_STORAGE = 'openai_key';
const listEl = document.getElementById('list');
const keyInput = document.getElementById('key');

function uid() { return 'u'+Math.random().toString(36).slice(2,9); }

async function getStoredKey() {
  return new Promise(res => chrome.storage.local.get([KEY_STORAGE], d => res(d[KEY_STORAGE] || '')));
}
async function setStoredKey(k) {
  return new Promise(res => chrome.storage.local.set({ [KEY_STORAGE]: k }, res));
}

async function loadHighlights() {
  const data = await new Promise(res => chrome.storage.local.get([H_KEY], d => res(d[H_KEY] || [])));
  renderList(data);
}

function renderList(items) {
  listEl.innerHTML = '';
  if (!items.length) {
    listEl.innerHTML = '<div class="small">No highlights saved yet — select text on any page to save.</div>';
    return;
  }
  items.forEach(it => {
    const row = document.createElement('div');
    row.className = 'item';
    const meta = document.createElement('div');
    meta.className = 'meta';
    const sel = document.createElement('div');
    sel.className = 'selected';
    sel.textContent = it.selectedText.length > 140 ? it.selectedText.slice(0,140)+'…' : it.selectedText;
    const title = document.createElement('div');
    title.className = 'title';
    const d = new Date(it.timestamp || Date.now());
    title.textContent = (it.title || it.url) + ' · ' + d.toLocaleString();
    meta.appendChild(sel);
    meta.appendChild(title);

    const controls = document.createElement('div');
    controls.className = 'controls';
    const openBtn = document.createElement('button');
    openBtn.textContent = 'Open';
    openBtn.addEventListener('click', () => openHighlight(it.id));

    const delBtn = document.createElement('button');
    delBtn.textContent = 'Delete';
    delBtn.className = 'secondary';
    delBtn.addEventListener('click', () => deleteHighlight(it.id));

    const sumBtn = document.createElement('button');
    sumBtn.textContent = 'Summarize';
    sumBtn.className = 'summ';
    sumBtn.addEventListener('click', () => summarizeHighlight(it));

    controls.appendChild(openBtn);
    controls.appendChild(sumBtn);
    controls.appendChild(delBtn);

    row.appendChild(meta);
    row.appendChild(controls);
    listEl.appendChild(row);
  });
}

async function openHighlight(id) {
  chrome.runtime.sendMessage({ action: 'open-highlight', id }, (res) => {
    // popup can close or inform user
    if (!res || !res.success) console.warn('open failed', res);
  });
}

async function deleteHighlight(id) {
  if (!confirm('Delete this highlight?')) return;
  chrome.runtime.sendMessage({ action: 'delete-highlight', id }, (res) => {
    if (res && res.success) loadHighlights();
  });
}

async function summarizeHighlight(item) {
  const key = await getStoredKey();
  if (!key) {
    alert('Paste your OpenAI API key (in the field above) to use Summarize.');
    return;
  }
  const prompt = `Summarize the following highlighted text in one short paragraph (2-3 sentences):\n\n${item.selectedText}\n\nIf needed, include one sentence about why it might be important.`;
  showTemporaryNotice('Summarizing…');

  try {
    // Try Chat Completions (gpt-3.5-turbo fallback)
    const resp = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${key}`
      },
      body: JSON.stringify({
        model: 'gpt-3.5-turbo',
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 150,
        temperature: 0.2
      })
    });
    const data = await resp.json();
    if (!resp.ok) {
      console.error(data);
      alert('OpenAI error: ' + (data.error?.message || resp.statusText));
      return;
    }
    const summary = (data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content) || 'No summary returned';
    showSummaryPopup(item, summary);
  } catch (err) {
    console.error(err);
    alert('Summarize failed: ' + err.message);
  }
}

function showSummaryPopup(item, text) {
  // Simple modal in popup
  const modal = document.createElement('div');
  Object.assign(modal.style, {
    position: 'fixed', left: '10px', right: '10px', top: '10px', bottom: '10px',
    background: '#fff', zIndex: 9999, border: '1px solid #ddd', padding: '12px', overflow: 'auto'
  });
  modal.innerHTML = `<h4>Summary</h4><div style="margin-bottom:10px">${escapeHtml(text)}</div><button id="close-sum">Close</button>`;
  document.body.appendChild(modal);
  document.getElementById('close-sum').addEventListener('click', () => { modal.remove(); });
}

function escapeHtml(s) {
  return (s + '').replace(/[&<>"']/g, (m) => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
}

function showTemporaryNotice(txt) {
  const n = document.createElement('div');
  Object.assign(n.style, {
    position: 'fixed', left: '12px', right: '12px', bottom: '12px',
    padding: '8px', background: '#222', color: '#fff', borderRadius: '6px', zIndex: 9999
  });
  n.textContent = txt;
  document.body.appendChild(n);
  setTimeout(() => n.remove(), 2200);
}

// store key when changed
keyInput.addEventListener('change', async (e) => {
  await setStoredKey(keyInput.value.trim());
  showTemporaryNotice('Key saved locally');
});

// on load
(async function init() {
  const k = await getStoredKey();
  keyInput.value = k || '';
  await loadHighlights();
})();
