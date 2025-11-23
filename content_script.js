// content_script.js
(() => {
  const FLOAT_ID = 'highlight-saver-float';
  let floatEl = null;

  // create floating prompt
  function createFloat() {
    if (floatEl) return;
    floatEl = document.createElement('div');
    floatEl.id = FLOAT_ID;
    Object.assign(floatEl.style, {
      position: 'absolute',
      zIndex: 2147483647,
      background: '#fff',
      border: '1px solid rgba(0,0,0,0.15)',
      padding: '6px 10px',
      borderRadius: '8px',
      boxShadow: '0 6px 18px rgba(0,0,0,0.12)',
      fontFamily: 'Arial, sans-serif',
      fontSize: '13px',
      cursor: 'pointer',
      transition: 'opacity 0.12s ease',
    });
    floatEl.textContent = 'Save Highlight?';
    floatEl.addEventListener('click', onSaveClick);
    document.body.appendChild(floatEl);
    floatEl.style.opacity = '0';
  }

  function showFloat(x, y) {
    createFloat();
    floatEl.style.left = (x + 6) + 'px';
    floatEl.style.top = (y - 36) + 'px';
    floatEl.style.opacity = '1';
  }

  function hideFloat() {
    if (floatEl) floatEl.style.opacity = '0';
  }

  function getSelectionTextInfo() {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) return null;
    const text = sel.toString().trim();
    if (!text) return null;
    // snippet: a bit of surrounding text if possible
    const range = sel.getRangeAt(0);
    let containerText = '';
    try {
      containerText = range.commonAncestorContainer.textContent || '';
    } catch (e) {
      containerText = text;
    }
    const snippet = containerText.length > 200 ? containerText.slice(0, 200) : containerText;
    return { text, snippet };
  }

  // when user clicks save: send to background to store
  function onSaveClick(ev) {
    ev.stopPropagation();
    const info = getSelectionTextInfo();
    if (!info) {
      hideFloat();
      return;
    }
    const payload = {
      url: location.href,
      title: document.title,
      selectedText: info.text,
      snippet: info.snippet,
      timestamp: Date.now()
    };
    chrome.runtime.sendMessage({ action: 'save-highlight', payload }, (res) => {
      // show quick visual feedback
      if (res && res.success) {
        showSavedToast('Saved ✓');
        hideFloat();
        window.getSelection().removeAllRanges();
      } else {
        showSavedToast('Save failed');
      }
    });
  }

  function showSavedToast(msg) {
    const t = document.createElement('div');
    Object.assign(t.style, {
      position: 'fixed',
      right: '20px',
      bottom: '20px',
      zIndex: 2147483647,
      background: '#222',
      color: '#fff',
      padding: '8px 12px',
      borderRadius: '8px',
      fontSize: '13px',
      fontFamily: 'Arial, sans-serif',
      boxShadow: '0 6px 18px rgba(0,0,0,0.12)'
    });
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.style.opacity = '0', 1400);
    setTimeout(() => t.remove(), 1800);
  }

  // Hide float on scroll/click
  function onDocClick(e) {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      hideFloat();
      return;
    }
    const info = getSelectionTextInfo();
    if (!info) {
      hideFloat();
      return;
    }
    // position float near mouse
    showFloat(e.clientX, e.clientY);
  }

  function onSelectionChange(e) {
    const info = getSelectionTextInfo();
    if (!info) {
      hideFloat();
      return;
    }
    // try to position near the end of selection
    const sel = window.getSelection();
    const range = sel.getRangeAt(0).cloneRange();
    const rect = range.getBoundingClientRect();
    const x = rect.left || (window.innerWidth / 2);
    const y = rect.top || (window.innerHeight / 2);
    showFloat(x, y);
  }

  // Highlight text in page by searching for first occurrence of the selectedText
  function highlightTextOnPage(targetText, highlightId) {
    if (!targetText) return;
    // Remove previous injected highlight marker for this id if present
    // Simple approach: find first text node occurrence of targetText and wrap it
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, null);
    let node;
    while (node = walker.nextNode()) {
      const idx = node.nodeValue && node.nodeValue.indexOf(targetText);
      if (idx >= 0) {
        const range = document.createRange();
        range.setStart(node, idx);
        range.setEnd(node, idx + targetText.length);
        const wrap = document.createElement('span');
        wrap.className = 'highlight-saver-injected';
        wrap.setAttribute('data-hl-id', highlightId || '');
        Object.assign(wrap.style, {
          background: 'rgba(255,235,59,0.7)',
          padding: '0 2px',
          borderRadius: '2px'
        });
        range.surroundContents(wrap);
        // scroll to it
        wrap.scrollIntoView({ behavior: 'smooth', block: 'center' });
        // remove after 8s to avoid permanent DOM changes (the highlight persists only visually for demo)
        setTimeout(() => {
          // keep it for demo - but you could remove after N seconds if wanted:
          // wrap.replaceWith(...wrap.childNodes);
        }, 8000);
        break;
      }
    }
  }

  // Listen for messages from popup/background
  chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (msg && msg.action === 'highlight-on-page') {
      highlightTextOnPage(msg.selectedText, msg.id);
      sendResponse({ success: true });
    }
  });

  // Show float when selection changes via mouseup or keyup
  document.addEventListener('mouseup', (e) => setTimeout(() => onDocClick(e), 10));
  document.addEventListener('keyup', (e) => {
    setTimeout(onSelectionChange, 10);
  });
  document.addEventListener('scroll', () => hideFloat(), { passive: true });

  // initial create to ensure element is available
  createFloat();
})();
