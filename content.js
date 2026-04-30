/* global chrome */

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  try {
    const type = message && typeof message.type === "string" ? message.type : "";

    if (type === "INJECT_OVERLAYS") {
      console.log("[DPC] Received overlay request", message.payload);
      sendResponse({ ok: true });
      return;
    }

    if (type === "CLEAR_OVERLAYS") {
      console.log("[DPC] Received clear request");
      sendResponse({ ok: true });
      return;
    }

    sendResponse({ ok: false });
  } catch (err) {
    console.error("[DPC] content.js message handler error", err);
    sendResponse({ ok: false });
  }
});

