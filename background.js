/* global chrome */

let lastScanTimestampMs = 0;

// MV3 service workers can't use ES module imports directly.
// We load shared logic via importScripts() and use globals it registers.
try {
  importScripts("lib/validator.js", "lib/geminiClient.js");
} catch (err) {
  console.error("[DPC] Failed to importScripts for Gemini modules.", err);
}

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function stripDataUrlPrefix(dataUrl) {
  if (typeof dataUrl !== "string") return "";
  const idx = dataUrl.indexOf("base64,");
  if (idx === -1) return "";
  return dataUrl.slice(idx + "base64,".length);
}

async function resizeScreenshotIfPossible(dataUrl) {
  // MV3 service workers have no DOM. If OffscreenCanvas is not available,
  // we skip resizing and use the raw screenshot.
  if (typeof OffscreenCanvas === "undefined") {
    return { base64: stripDataUrlPrefix(dataUrl), resized: false };
  }

  try {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const bitmap = await createImageBitmap(blob);

    const maxWidth = 1280;
    const srcWidth = Number(bitmap.width) || 0;
    const srcHeight = Number(bitmap.height) || 0;
    if (!srcWidth || !srcHeight) return { base64: stripDataUrlPrefix(dataUrl), resized: false };

    if (srcWidth <= maxWidth) {
      return { base64: stripDataUrlPrefix(dataUrl), resized: false };
    }

    const scale = maxWidth / srcWidth;
    const targetWidth = Math.round(srcWidth * scale);
    const targetHeight = Math.round(srcHeight * scale);

    const canvas = new OffscreenCanvas(targetWidth, targetHeight);
    const ctx = canvas.getContext("2d");
    if (!ctx) return { base64: stripDataUrlPrefix(dataUrl), resized: false };

    ctx.drawImage(bitmap, 0, 0, targetWidth, targetHeight);
    const outBlob = await canvas.convertToBlob({ type: "image/png", quality: 0.92 });
    const outBuffer = await outBlob.arrayBuffer();
    return { base64: arrayBufferToBase64(outBuffer), resized: true };
  } catch (err) {
    console.warn("[DPC] Screenshot resize failed; using raw.", err);
    return { base64: stripDataUrlPrefix(dataUrl), resized: false };
  }
}

async function getActiveTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs && tabs[0] ? tabs[0] : null;
}

async function extractDomSignals(tabId) {
  await chrome.scripting.executeScript({
    target: { tabId },
    files: ["lib/domExtractor.js"]
  });

  const results = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      try {
        // eslint-disable-next-line no-undef
        return typeof window !== "undefined" && window.__DPC_extractDOM ? window.__DPC_extractDOM() : null;
      } catch (e) {
        return { extractionError: true, errorMessage: e && e.message ? String(e.message) : "DOM extraction failed." };
      }
    }
  });

  const value = results && results[0] ? results[0].result : null;
  return value;
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      const type = message && typeof message.type === "string" ? message.type : "";

      if (type === "CAPTURE_FULL_PAYLOAD") {
        const now = Date.now();
        const delta = now - lastScanTimestampMs;
        if (lastScanTimestampMs && delta < 3000) {
          sendResponse({ error: "COOLDOWN", retryAfter: 3000 - delta });
          return;
        }
        lastScanTimestampMs = now;

        const tab = await getActiveTab();
        if (!tab || !tab.id) {
          sendResponse({ error: "[DPC] No active tab found." });
          return;
        }

        const tabId = tab.id;

        let domSignals = null;
        try {
          domSignals = await extractDomSignals(tabId);
        } catch (err) {
          console.error("[DPC] DOM extraction failed.", err);
          sendResponse({ error: "[DPC] DOM extraction failed." });
          return;
        }

        if (!domSignals || typeof domSignals !== "object") {
          sendResponse({ error: "[DPC] DOM extraction returned empty result." });
          return;
        }

        if (domSignals && domSignals.extractionError) {
          sendResponse({
            error: `[DPC] DOM extraction error: ${domSignals.errorMessage || "Unknown error"}`
          });
          return;
        }

        let screenshotDataUrl = "";
        try {
          screenshotDataUrl = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "png" });
        } catch (err) {
          console.error("[DPC] Screenshot capture failed.", err);
          sendResponse({ error: "[DPC] Screenshot capture failed." });
          return;
        }

        const { base64 } = await resizeScreenshotIfPossible(screenshotDataUrl);

        const pageText =
          domSignals &&
          domSignals.extractedTexts &&
          typeof domSignals.extractedTexts.bodyText === "string"
            ? domSignals.extractedTexts.bodyText
            : "";

        const pageUrl = typeof domSignals.pageUrl === "string" ? domSignals.pageUrl : "";
        const pageTitle = typeof domSignals.pageTitle === "string" ? domSignals.pageTitle : "";

        const analyze = globalThis.__DPC_analyzeScreenshot;
        if (typeof analyze !== "function") {
          sendResponse({ error: "[DPC] Gemini client not loaded" });
          return;
        }

        const geminiResponse = await analyze(base64, pageText, domSignals);

        sendResponse({ geminiResponse, domSignals, pageUrl, pageTitle });
        return;
      }

      if (type === "INJECT_OVERLAYS") {
        const tab = await getActiveTab();
        if (!tab || !tab.id) {
          sendResponse({ error: "[DPC] No active tab for overlay injection." });
          return;
        }
        await chrome.tabs.sendMessage(tab.id, { type: "INJECT_OVERLAYS", payload: message.payload });
        sendResponse({ ok: true });
        return;
      }

      if (type === "CLEAR_OVERLAYS") {
        const tab = await getActiveTab();
        if (!tab || !tab.id) {
          sendResponse({ error: "[DPC] No active tab for clearing overlays." });
          return;
        }
        await chrome.tabs.sendMessage(tab.id, { type: "CLEAR_OVERLAYS" });
        sendResponse({ ok: true });
        return;
      }

      sendResponse({ error: "[DPC] Unknown message type." });
    } catch (err) {
      const msg = err && typeof err === "object" && "message" in err ? String(err.message) : "Unknown error.";
      console.error("[DPC] Service worker error.", err);
      sendResponse({ error: `[DPC] ${msg}` });
    }
  })();

  return true; // keep sendResponse alive for async
});

