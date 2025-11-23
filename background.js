// background.js
const H_KEY = 'highlights_v1';

// helper: get highlights
async function getHighlights() {
  return new Promise((res) => {
    chrome.storage.local.get([H_KEY], (data) => {
      res(data[H_KEY] || []);
    });
  });
}

// helper: set highlights
async function setHighlights(list) {
  return new Promise((res) => {
    chrome.storage.local.set({ [H_KEY]: list }, () => res());
  });
}

// handle messages
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      if (msg.action === 'save-highlight' && msg.payload) {
        const list = await getHighlights();
        const id = 'h_' + Date.now() + '_' + Math.random().toString(36).slice(2,8);
        const item = Object.assign({ id }, msg.payload);
        list.unshift(item); // newest first
        await setHighlights(list);
        sendResponse({ success: true, item });
      } else if (msg.action === 'get-highlights') {
        const list = await getHighlights();
        sendResponse({ success: true, list });
      } else if (msg.action === 'delete-highlight' && msg.id) {
        let list = await getHighlights();
        list = list.filter(h => h.id !== msg.id);
        await setHighlights(list);
        sendResponse({ success: true });
      } else if (msg.action === 'open-highlight' && msg.id) {
        const list = await getHighlights();
        const item = list.find(h => h.id === msg.id);
        if (!item) { sendResponse({ success: false, error: 'not found' }); return; }
        // open page in new tab
        chrome.tabs.create({ url: item.url }, (tab) => {
          // after a short delay, send a message to content script in that tab to highlight
          const trySend = () => {
            chrome.tabs.sendMessage(tab.id, { action: 'highlight-on-page', selectedText: item.selectedText, id: item.id }, (res) => {
              // may fail if content script not yet injected - try again after delay
            });
          };
          // try after a short timeout; content_scripts run at document_idle usually
          setTimeout(trySend, 800);
          setTimeout(trySend, 1600);
          sendResponse({ success: true });
        });
      } else {
        sendResponse({ success: false, error: 'unknown action' });
      }
    } catch (err) {
      console.error(err);
      sendResponse({ success: false, error: err.message });
    }
  })();

  // return true to indicate async sendResponse
  return true;
});
