chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'toggle-parkur') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !/^https?:\/\//i.test(tab.url || '')) return;

  try {
    const [{ result: isActive }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        if (window.__DOM_PARKUR_API__) {
          window.__DOM_PARKUR_API__.destroy();
          return true;
        }
        return false;
      }
    });
    if (!isActive) {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ['game.js']
      });
    }
  } catch (_) {}
});
