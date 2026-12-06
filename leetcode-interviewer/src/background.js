// Clicking the toolbar icon opens the side panel.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(console.error);

// The "Your turn" shortcut works while the LeetCode editor has the focus,
// where the panel's button cannot be clicked without leaving the editor.
chrome.commands.onCommand.addListener((command) => {
  if (command !== 'your-turn') return;
  fetch('http://127.0.0.1:8737/turn', { method: 'POST' }).catch(() => {});
});
