let searchPanel = null;
let searchVisible = false;
let currentResults = [];
let currentResultIndex = -1;
let highlightedElements = [];

console.log("ChatGPT Message Search extension loaded");

// Listen for hotkey from background
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  console.log("Content script received message:", msg);
  if (msg?.type === "TOGGLE_MESSAGE_SEARCH") {
    toggleSearch();
    sendResponse({ success: true });
  }
  return true;
});

function toggleSearch() {
  console.log("Toggling search panel, current state:", searchVisible);
  searchVisible ? hideSearch() : showSearch();
}

function showSearch() {
  console.log("Showing search panel");
  if (!searchPanel) {
    createSearchPanel();
  }
  searchPanel.style.display = "block";
  searchVisible = true;
  
  // Focus the search input
  setTimeout(() => {
    const input = searchPanel.querySelector('#msg-search-input');
    if (input) input.focus();
  }, 100);
}

function hideSearch() {
  console.log("Hiding search panel");
  if (searchPanel) {
    searchPanel.style.display = "none";
  }
  searchVisible = false;
  clearHighlights();
}

function createSearchPanel() {
  // Create the search panel
  searchPanel = document.createElement('div');
  searchPanel.id = 'msg-search-panel';
  searchPanel.innerHTML = `
    <div class="msg-search-container">
      <div class="msg-search-header">
        <input type="text" id="msg-search-input" placeholder="Search messages in this chat..." />
        <div class="msg-search-nav">
          <button id="msg-search-prev" title="Previous result">↑</button>
          <span id="msg-search-counter">0/0</span>
          <button id="msg-search-next" title="Next result">↓</button>
        </div>
        <button id="msg-search-close" title="Close">×</button>
      </div>
    </div>
  `;
  
  // Add styles
  const style = document.createElement('style');
  style.textContent = `
    #msg-search-panel {
      position: fixed !important;
      top: 20px !important;
      right: 20px !important;
      z-index: 999999 !important;
      background: #2f2f2f !important;
      border: 1px solid #555 !important;
      border-radius: 8px !important;
      padding: 12px !important;
      box-shadow: 0 4px 20px rgba(0,0,0,0.3) !important;
      font-family: system-ui, -apple-system, sans-serif !important;
      min-width: 350px !important;
    }
    
    .msg-search-container {
      display: flex !important;
      flex-direction: column !important;
      gap: 8px !important;
    }
    
    .msg-search-header {
      display: flex !important;
      align-items: center !important;
      gap: 8px !important;
    }
    
    #msg-search-input {
      flex: 1 !important;
      padding: 8px 12px !important;
      border: 1px solid #555 !important;
      border-radius: 4px !important;
      background: #1a1a1a !important;
      color: #fff !important;
      font-size: 14px !important;
      outline: none !important;
    }
    
    #msg-search-input:focus {
      border-color: #4a9eff !important;
    }
    
    .msg-search-nav {
      display: flex !important;
      align-items: center !important;
      gap: 4px !important;
    }
    
    #msg-search-prev, #msg-search-next, #msg-search-close {
      background: #1a1a1a !important;
      border: 1px solid #555 !important;
      color: #fff !important;
      padding: 6px 10px !important;
      border-radius: 4px !important;
      cursor: pointer !important;
      font-size: 12px !important;
    }
    
    #msg-search-prev:hover, #msg-search-next:hover, #msg-search-close:hover {
      background: #333 !important;
    }
    
    #msg-search-counter {
      color: #ccc !important;
      font-size: 12px !important;
      min-width: 40px !important;
      text-align: center !important;
    }
    
    .msg-search-highlight {
      background-color: #ffff00 !important;
      color: #000 !important;
      padding: 1px 2px !important;
      border-radius: 2px !important;
    }
    
    .msg-search-current {
      background-color: #ff6b35 !important;
      color: #fff !important;
    }
  `;
  
  document.head.appendChild(style);
  document.body.appendChild(searchPanel);
  
  // Add event listeners
  const input = searchPanel.querySelector('#msg-search-input');
  const prevBtn = searchPanel.querySelector('#msg-search-prev');
  const nextBtn = searchPanel.querySelector('#msg-search-next');
  const closeBtn = searchPanel.querySelector('#msg-search-close');
  
  input.addEventListener('input', handleSearch);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (e.shiftKey) {
        goToPrevious();
      } else {
        goToNext();
      }
    } else if (e.key === 'Escape') {
      hideSearch();
    }
  });
  
  prevBtn.addEventListener('click', goToPrevious);
  nextBtn.addEventListener('click', goToNext);
  closeBtn.addEventListener('click', hideSearch);
}

function handleSearch() {
  const query = document.querySelector('#msg-search-input').value.trim();
  clearHighlights();
  
  if (!query) {
    updateCounter(0, 0);
    return;
  }
  
  searchInMessages(query);
}

function searchInMessages(query) {
  const messages = getAllMessages();
  currentResults = [];
  
  messages.forEach((messageEl, msgIndex) => {
    const text = messageEl.textContent || messageEl.innerText || '';
    const regex = new RegExp(escapeRegex(query), 'gi');
    let match;
    
    while ((match = regex.exec(text)) !== null) {
      currentResults.push({
        element: messageEl,
        text: text,
        start: match.index,
        end: match.index + match[0].length,
        messageIndex: msgIndex
      });
    }
  });
  
  highlightResults();
  updateCounter(currentResults.length, currentResults.length > 0 ? 1 : 0);
  
  if (currentResults.length > 0) {
    currentResultIndex = 0;
    scrollToResult(0);
  }
}

function getAllMessages() {
  // Try multiple selectors for different ChatGPT UI versions
  const selectors = [
    '[data-message-author-role]',
    '[data-testid="conversation-turn"]',
    '.group .text-base',
    '.markdown',
    '[class*="message"]',
    '.flex.flex-col .whitespace-pre-wrap'
  ];
  
  let messages = [];
  for (const selector of selectors) {
    messages = Array.from(document.querySelectorAll(selector));
    if (messages.length > 0) {
      console.log(`Found ${messages.length} messages using selector: ${selector}`);
      break;
    }
  }
  
  return messages;
}

function highlightResults() {
  const query = document.querySelector('#msg-search-input').value.trim();
  if (!query) return;
  
  currentResults.forEach((result, index) => {
    highlightTextInElement(result.element, query, index);
  });
}

function highlightTextInElement(element, query, resultIndex) {
  const walker = document.createTreeWalker(
    element,
    NodeFilter.SHOW_TEXT,
    null,
    false
  );
  
  const textNodes = [];
  let node;
  while (node = walker.nextNode()) {
    textNodes.push(node);
  }
  
  const regex = new RegExp(escapeRegex(query), 'gi');
  
  textNodes.forEach(textNode => {
    const text = textNode.textContent;
    if (regex.test(text)) {
      const parent = textNode.parentNode;
      const wrapper = document.createElement('span');
      wrapper.innerHTML = text.replace(regex, (match) => {
        return `<span class="msg-search-highlight" data-result-index="${resultIndex}">${match}</span>`;
      });
      
      parent.insertBefore(wrapper, textNode);
      parent.removeChild(textNode);
      highlightedElements.push(wrapper);
    }
  });
}

function clearHighlights() {
  highlightedElements.forEach(el => {
    const parent = el.parentNode;
    if (parent) {
      parent.insertBefore(document.createTextNode(el.textContent), el);
      parent.removeChild(el);
    }
  });
  highlightedElements = [];
  
  // Also remove any existing highlight spans
  document.querySelectorAll('.msg-search-highlight').forEach(el => {
    const parent = el.parentNode;
    if (parent) {
      parent.insertBefore(document.createTextNode(el.textContent), el);
      parent.removeChild(el);
    }
  });
}

function goToNext() {
  if (currentResults.length === 0) return;
  currentResultIndex = (currentResultIndex + 1) % currentResults.length;
  scrollToResult(currentResultIndex);
  updateCounter(currentResults.length, currentResultIndex + 1);
}

function goToPrevious() {
  if (currentResults.length === 0) return;
  currentResultIndex = currentResultIndex <= 0 ? currentResults.length - 1 : currentResultIndex - 1;
  scrollToResult(currentResultIndex);
  updateCounter(currentResults.length, currentResultIndex + 1);
}

function scrollToResult(index) {
  if (index < 0 || index >= currentResults.length) return;
  
  // Remove current highlight
  document.querySelectorAll('.msg-search-current').forEach(el => {
    el.classList.remove('msg-search-current');
  });
  
  // Add current highlight
  const highlights = document.querySelectorAll(`.msg-search-highlight[data-result-index="${index}"]`);
  if (highlights.length > 0) {
    highlights[0].classList.add('msg-search-current');
    highlights[0].scrollIntoView({ 
      behavior: 'smooth', 
      block: 'center',
      inline: 'nearest'
    });
  }
}

function updateCounter(total, current) {
  const counter = document.querySelector('#msg-search-counter');
  if (counter) {
    counter.textContent = `${current}/${total}`;
  }
}

function escapeRegex(string) {
  return string.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Initialize
console.log("ChatGPT Message Search initialized");