// Listen for the keyboard shortcut and tell content script to toggle search
chrome.commands.onCommand.addListener(async (command) => {
  if (command !== "toggle-search") return;
  
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  
  // Check if we're on ChatGPT
  if (!tab.url.includes('chat.openai.com') && !tab.url.includes('chatgpt.com')) {
    return;
  }
  
  chrome.tabs.sendMessage(tab.id, { type: "TOGGLE_MESSAGE_SEARCH" });
});

// Optional: respond to pings
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.action === "ping") {
    sendResponse({ ok: true, from: "background" });
    return true;
  }
});