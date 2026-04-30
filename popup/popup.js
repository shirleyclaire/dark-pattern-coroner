/* global chrome */

const STATES = ["apikey", "idle", "loading", "results", "error"];

/**
 * Shows only the requested popup state.
 * @param {"apikey"|"idle"|"loading"|"results"|"error"} stateName
 */
function showState(stateName) {
  const nodes = document.querySelectorAll ? document.querySelectorAll(".state") : [];
  for (const n of nodes) n.classList.add("hidden");

  const el = document.getElementById(`state-${stateName}`);
  if (el) el.classList.remove("hidden");
}

function setError(message) {
  const el = document.getElementById("error-message");
  if (el) el.textContent = message || "Unknown error.";
  showState("error");
}

function setScanCooldown(btn, ms) {
  if (!btn) return;
  btn.disabled = true;
  setTimeout(() => {
    btn.disabled = false;
  }, ms);
}

async function init() {
  for (const s of STATES) {
    const el = document.getElementById(`state-${s}`);
    if (el) el.classList.add("hidden");
  }

  try {
    const stored = await chrome.storage.local.get(["gemini_api_key"]);
    const key = stored && typeof stored.gemini_api_key === "string" ? stored.gemini_api_key.trim() : "";
    if (!key) showState("apikey");
    else showState("idle");
  } catch (err) {
    console.error("[DPC] Failed to read API key from storage.", err);
    setError("Could not read saved API key. Please try again.");
    return;
  }

  const saveBtn = document.getElementById("apikey-save");
  const input = document.getElementById("apikey-input");
  if (saveBtn) {
    saveBtn.addEventListener("click", async () => {
      try {
        const value = input && typeof input.value === "string" ? input.value.trim() : "";
        if (!value) {
          setError("API key cannot be empty.");
          return;
        }
        await chrome.storage.local.set({ gemini_api_key: value });
        console.log("[DPC] API key saved.");
        showState("idle");
      } catch (err) {
        console.error("[DPC] Failed to save API key.", err);
        setError("Could not save API key. Please try again.");
      }
    });
  }

  const scanBtn = document.getElementById("btn-scan");
  if (scanBtn) {
    scanBtn.addEventListener("click", async () => {
      setScanCooldown(scanBtn, 3000);
      showState("loading");
      try {
        const resp = await chrome.runtime.sendMessage({ type: "CAPTURE_FULL_PAYLOAD" });
        console.log("[DPC] Full payload received:", resp);
        // Results rendering comes in Prompt 4.
        showState("idle");
      } catch (err) {
        console.error("[DPC] CAPTURE_FULL_PAYLOAD failed.", err);
        setError("Scan failed. Please try again.");
      }
    });
  }

  const retryBtn = document.getElementById("btn-retry");
  if (retryBtn) {
    retryBtn.addEventListener("click", () => {
      showState("idle");
    });
  }
}

document.addEventListener("DOMContentLoaded", () => {
  init().catch((err) => {
    console.error("[DPC] Popup init crashed.", err);
    setError("Popup crashed during startup.");
  });
});

