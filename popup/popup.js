/* global chrome, window */

const STATES = ["apikey", "idle", "loading", "results", "error"];

// =========================
// Module-level scan state
// =========================
let scanState = {
  geminiResponse: null,
  patternsDetected: null,
  languageMismatch: false,
  mixedScript: false,
  currentPersona: "general",
  lastScanResult: null,
  isDemoMode: false,
  demoScenarioName: ""
};

let demoIndex = 0;
let lastScanTimestamp = null;
let isScanInFlight = false;

function makeInitialScanState() {
  return {
    geminiResponse: null,
    patternsDetected: null,
    languageMismatch: false,
    mixedScript: false,
    currentPersona: "general",
    lastScanResult: null,
    isDemoMode: false,
    demoScenarioName: ""
  };
}

function nowTimestamp() {
  const d = new Date();
  return d.toLocaleString();
}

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

function validateAndSanitizeGeminiResponse(geminiResponse) {
  if (!geminiResponse || typeof geminiResponse !== "object") {
    return { ok: false, sanitized: null };
  }

  if (!Array.isArray(geminiResponse.patterns_detected)) {
    return { ok: false, sanitized: null };
  }

  const cleaned = geminiResponse.patterns_detected.filter((p) => {
    if (!p || typeof p !== "object") return false;
    if (typeof p.pattern_id !== "string") return false;
    if (typeof p.confidence !== "number") return false;
    if (typeof p.plain_explanation !== "string") return false;
    if (typeof p.protective_action !== "string") return false;
    if (typeof p.why_this_matters !== "string") return false;
    return true;
  });

  return {
    ok: true,
    sanitized: {
      ...geminiResponse,
      patterns_detected: cleaned
    }
  };
}

function clearResultsContainer() {
  const container = document.getElementById("results-container");
  if (!container) return null;
  container.innerHTML = "";
  return container;
}

function el(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text !== undefined && text !== null) n.textContent = String(text);
  return n;
}

function confidenceLabel(conf) {
  if (conf < 0.5) return { text: "low confidence", className: "confidence-label confidence-low" };
  if (conf <= 0.8) return { text: "moderate", className: "confidence-label confidence-moderate" };
  return { text: "high", className: "confidence-label confidence-high" };
}

function severityDotClass(rawScore) {
  if (rawScore > 12) return "severity-dot severity-red";
  if (rawScore > 7 && rawScore <= 12) return "severity-dot severity-orange";
  return "severity-dot severity-yellow";
}

function findGeminiPattern(geminiResponse, patternId) {
  const arr = geminiResponse && Array.isArray(geminiResponse.patterns_detected) ? geminiResponse.patterns_detected : [];
  return arr.find((p) => p && typeof p === "object" && p.pattern_id === patternId) || null;
}

/**
 * Populates #results-container and shows the results state.
 * @param {object} scorerResult
 * @param {object} geminiResponse
 * @param {boolean} isDemoMode
 * @param {string} scenarioName
 */
function renderResults(scorerResult, geminiResponse, isDemoMode, scenarioName) {
  if (!scanState || typeof scanState !== "object") {
    setError("Analysis failed. Please retry.");
    return;
  }

  const container = clearResultsContainer();
  if (!container) return;

  const header = el("div", "sticky-header");
  const headerTop = el("div", "header-top");
  headerTop.appendChild(el("div", "app-name-small", "Dark Pattern Coroner"));

  if (isDemoMode) {
    const badge = el("span", "demo-badge", "DEMO");
    headerTop.appendChild(badge);
  }
  header.appendChild(headerTop);

  if (scenarioName) {
    header.appendChild(el("div", "scenario-name", scenarioName));
  }

  const scoreSection = el("div", "score-section");
  const circle = el("div", "score-circle");
  circle.style.background = scorerResult && scorerResult.trafficLight ? scorerResult.trafficLight.color : "#999";
  circle.appendChild(el("div", "score-number", scorerResult && typeof scorerResult.harmIndex === "number" ? scorerResult.harmIndex : 0));
  scoreSection.appendChild(circle);

  const tlLabel = scorerResult && scorerResult.trafficLight ? `${scorerResult.trafficLight.emoji} ${scorerResult.trafficLight.label}` : "—";
  scoreSection.appendChild(el("div", "traffic-label", tlLabel));

  const n = scorerResult && Array.isArray(scorerResult.patternScores) ? scorerResult.patternScores.length : 0;
  scoreSection.appendChild(el("div", "pattern-count", `${n} pattern(s) detected`));
  header.appendChild(scoreSection);

  // Persona selector
  const personaRow = el("div", "persona-row");
  const personas = [
    { id: "general", label: "General" },
    { id: "low_literacy", label: "Low-Literacy" },
    { id: "elderly", label: "Elderly" }
  ];
  for (const p of personas) {
    const b = el("button", "persona-btn", p.label);
    if (scanState.currentPersona === p.id) b.classList.add("active");
    b.addEventListener("click", () => {
      // Persona recalculation flow — must use stored scanState only
      scanState.currentPersona = p.id;
      const calc = window.__DPC && window.__DPC.calculateHarmIndex;
      if (typeof calc !== "function") {
        setError("Scoring engine not loaded.");
        return;
      }
      const newResult = calc(
        Array.isArray(scanState.patternsDetected) ? scanState.patternsDetected : [],
        scanState.currentPersona,
        Boolean(scanState.languageMismatch),
        Boolean(scanState.mixedScript)
      );
      scanState.lastScanResult = newResult;
      renderResults(newResult, scanState.geminiResponse, scanState.isDemoMode, scanState.demoScenarioName);
    });
    personaRow.appendChild(b);
  }
  container.appendChild(header);
  container.appendChild(personaRow);

  // Language banner
  if (scanState.languageMismatch === true || scanState.mixedScript === true) {
    const banner = el("div", "language-banner");
    const top = el("div", "language-banner-top", "⚠ Legal text is in a different language than the UI");
    banner.appendChild(top);
    if (scanState.mixedScript === true) {
      banner.appendChild(el("div", "language-banner-sub", "Mixed scripts detected — consent wording may be unclear to users"));
    }
    container.appendChild(banner);
  }

  // No patterns / partial scan / pattern list
  const patternsDetectedArr = geminiResponse && Array.isArray(geminiResponse.patterns_detected) ? geminiResponse.patterns_detected : [];
  const noPatternsFound = Boolean(geminiResponse && geminiResponse.no_patterns_found === true);

  const scored = scorerResult && Array.isArray(scorerResult.patternScores) ? [...scorerResult.patternScores] : [];
  scored.sort((a, b) => (b.rawScore || 0) - (a.rawScore || 0));

  // Partial scan MUST take precedence (exact condition).
  if (patternsDetectedArr.length === 0 && noPatternsFound === false) {
    const box = el("div", "empty-state empty-state-amber");
    box.appendChild(el("div", "empty-icon", "⚠"));
    box.appendChild(el("div", "empty-title", "Partial scan — results unclear"));
    box.appendChild(el("div", "empty-sub", "Could not fully analyze this page. Review it manually."));
    container.appendChild(box);
  } else if (noPatternsFound || scored.length === 0) {
    // No patterns state
    const box = el("div", "empty-state empty-state-green");
    box.appendChild(el("div", "empty-icon", "✅"));
    box.appendChild(el("div", "empty-title", "No manipulative patterns detected"));
    box.appendChild(el("div", "empty-sub", "This page appears safe. Stay cautious on any financial site."));
    container.appendChild(box);
  } else {
    const list = el("div", "pattern-list");
    for (const s of scored) {
      const card = el("div", "pattern-card");
      const row = el("div", "pattern-row");
      const name = el("div", "pattern-name", s.patternName || s.pattern_id);
      const dot = el("span", severityDotClass(Number(s.rawScore) || 0));
      row.appendChild(dot);
      row.appendChild(name);

      const confPercent = Math.round((Number(s.effectiveConfidence) || 0) * 100);
      const conf = confidenceLabel(Number(s.effectiveConfidence) || 0);
      const confWrap = el("div", "pattern-confidence");
      confWrap.appendChild(el("span", "confidence-percent", `${confPercent}%`));
      const confTag = el("span", conf.className, conf.text);
      confWrap.appendChild(confTag);
      row.appendChild(confWrap);
      card.appendChild(row);

      const gp = findGeminiPattern(geminiResponse, s.pattern_id) || {};
      if (typeof gp.evidence === "string" && gp.evidence.trim()) {
        console.log("[DPC] Evidence:", s.pattern_id, gp.evidence);
        card.title = gp.evidence;
      }
      card.appendChild(el("div", "plain-explanation", gp.plain_explanation || "This pattern may affect your experience."));

      const why = el("div", "why-matters-box");
      why.appendChild(el("div", "why-matters-text", `⚡ Why this matters: ${gp.why_this_matters || "This could lead to unintended commitments."}`));
      card.appendChild(why);

      const act = el("div", "protective-action-box");
      act.appendChild(el("div", "protective-action-text", `✅ What to do: ${gp.protective_action || "Review this section carefully before proceeding."}`));
      card.appendChild(act);

      list.appendChild(card);
    }
    container.appendChild(list);
  }

  // Footer
  const footer = el("div", "results-footer");
  footer.appendChild(el("div", "scanned-at", `Scanned at ${lastScanTimestamp || nowTimestamp()}`));

  if (!isDemoMode) {
    const scanAgain = el("a", "scan-again-link", "Scan again");
    scanAgain.href = "#";
    scanAgain.addEventListener("click", (e) => {
      e.preventDefault();
      resetScanStateForRealScan();
      doRealScan();
    });
    footer.appendChild(scanAgain);
  }

  container.appendChild(footer);
  showState("results");
}

// Export for debugging/QA (and Prompt 4 requirement).
window.__DPC = window.__DPC || {};
window.__DPC.renderResults = renderResults;

function renderFallbackSafetyCheck(domSignals, reasonText) {
  const container = clearResultsContainer();
  if (!container) return;

  const header = el("div", "sticky-header");
  const headerTop = el("div", "header-top");
  headerTop.appendChild(el("div", "app-name-small", "Dark Pattern Coroner"));
  header.appendChild(headerTop);
  header.appendChild(el("div", "scenario-name", "Basic Safety Check"));
  container.appendChild(header);

  const banner = el("div", "language-banner");
  banner.appendChild(el("div", "language-banner-top", "⚠ AI analysis failed. Showing basic safety check."));
  if (reasonText) banner.appendChild(el("div", "language-banner-sub", reasonText));
  container.appendChild(banner);

  const checked = Number(domSignals && domSignals.checkedCheckboxesCount) || 0;
  const timers = Number(domSignals && domSignals.visibleTimers) || 0;
  const list = el("div", "pattern-list");

  const card1 = el("div", "pattern-card");
  card1.appendChild(el("div", "pattern-name", "Pre-checked checkboxes"));
  card1.appendChild(
    el(
      "div",
      "plain-explanation",
      checked > 0
        ? `Found ${checked} pre-checked checkbox(es). Review consent boxes before proceeding.`
        : "No pre-checked checkboxes detected."
    )
  );
  list.appendChild(card1);

  const card2 = el("div", "pattern-card");
  card2.appendChild(el("div", "pattern-name", "Countdown pressure"));
  card2.appendChild(
    el(
      "div",
      "plain-explanation",
      timers > 0
        ? `Found ${timers} timer element(s). Timers can create pressure to decide quickly.`
        : "No visible countdown timers detected."
    )
  );
  list.appendChild(card2);

  container.appendChild(list);
  lastScanTimestamp = nowTimestamp();

  const footer = el("div", "results-footer");
  footer.appendChild(el("div", "scanned-at", `Scanned at ${lastScanTimestamp}`));
  const scanAgain = el("a", "scan-again-link", "Scan again");
  scanAgain.href = "#";
  scanAgain.addEventListener("click", (e) => {
    e.preventDefault();
    resetScanStateForRealScan();
    doRealScan();
  });
  footer.appendChild(scanAgain);
  container.appendChild(footer);

  showState("results");
}

function resetScanStateForRealScan() {
  scanState = makeInitialScanState();
  scanState.isDemoMode = false;
}

async function doRealScan() {
  if (isScanInFlight) {
    console.warn("[DPC] Scan already in progress, ignoring duplicate request.");
    return;
  }

  const scanBtn = document.getElementById("btn-scan");
  setScanCooldown(scanBtn, 3000);
  isScanInFlight = true;
  showState("loading");
  resetScanStateForRealScan();

  try {
    const resp = await chrome.runtime.sendMessage({ type: "CAPTURE_FULL_PAYLOAD" });
    if (resp && resp.error) {
      console.error("[DPC] Scan error:", resp.error);
      setError(String(resp.error));
      return;
    }

    if (!resp || !resp.geminiResponse) {
      console.error("[DPC] Missing geminiResponse in scan payload.", resp);
      renderFallbackSafetyCheck(resp && resp.domSignals ? resp.domSignals : null, "Scan payload was incomplete.");
      return;
    }

    if (resp.geminiResponse && resp.geminiResponse.error) {
      console.error("[DPC] Gemini error:", resp.geminiResponse.error);
      renderFallbackSafetyCheck(resp.domSignals || null, String(resp.geminiResponse.error));
      return;
    }

    const validated = validateAndSanitizeGeminiResponse(resp.geminiResponse);
    if (!validated.ok || !validated.sanitized) {
      setError("Analysis failed. Please retry.");
      return;
    }

    const geminiResponse = validated.sanitized;
    const patternsDetected = Array.isArray(geminiResponse.patterns_detected) ? geminiResponse.patterns_detected : [];
    const domSignals = resp.domSignals || null;

    const detect = window.__DPC && window.__DPC.detectLanguageMismatch;
    const lang = typeof detect === "function" ? detect(geminiResponse, domSignals) : { languageMismatch: false, mixedScript: false };

    scanState.geminiResponse = geminiResponse;
    scanState.patternsDetected = patternsDetected;
    scanState.languageMismatch = Boolean(geminiResponse.language_mismatch) || Boolean(lang.languageMismatch);
    scanState.mixedScript = Boolean(lang.mixedScript);
    // Keep currentPersona as-is; default is "general"

    const calc = window.__DPC && window.__DPC.calculateHarmIndex;
    if (typeof calc !== "function") {
      setError("Scoring engine not loaded.");
      return;
    }

    const scorerResult = calc(patternsDetected, scanState.currentPersona, scanState.languageMismatch, scanState.mixedScript);
    scanState.lastScanResult = scorerResult;
    lastScanTimestamp = nowTimestamp();

    renderResults(scorerResult, geminiResponse, false, "");
  } catch (err) {
    console.error("[DPC] CAPTURE_FULL_PAYLOAD failed.", err);
    setError("Scan failed. Please try again.");
  } finally {
    isScanInFlight = false;
  }
}

function runDemoCycle() {
  const scenarios = window.__DPC && Array.isArray(window.__DPC.DEMO_SCENARIOS) ? window.__DPC.DEMO_SCENARIOS : [];
  if (!scenarios.length) {
    setError("Demo scenarios not loaded.");
    return;
  }

  const scenario = scenarios[demoIndex % scenarios.length];
  demoIndex += 1;

  scanState = makeInitialScanState();
  scanState.isDemoMode = true;
  scanState.demoScenarioName = scenario.scenarioName || "";

  const validated = validateAndSanitizeGeminiResponse(scenario.geminiResponse || null);
  if (!validated.ok || !validated.sanitized) {
    setError("Analysis failed. Please retry.");
    return;
  }
  scanState.geminiResponse = validated.sanitized;
  scanState.patternsDetected =
    scenario && validated.sanitized && Array.isArray(validated.sanitized.patterns_detected)
      ? validated.sanitized.patterns_detected
      : [];

  const detect = window.__DPC && window.__DPC.detectLanguageMismatch;
  const lang = typeof detect === "function" ? detect(scanState.geminiResponse, scenario.domSignals || null) : { languageMismatch: false, mixedScript: false };
  scanState.languageMismatch = Boolean(scanState.geminiResponse.language_mismatch) || Boolean(lang.languageMismatch);
  scanState.mixedScript = Boolean(lang.mixedScript);

  scanState.currentPersona = "general";

  const calc = window.__DPC && window.__DPC.calculateHarmIndex;
  if (typeof calc !== "function") {
    setError("Scoring engine not loaded.");
    return;
  }

  const scorerResult = calc(scanState.patternsDetected, scanState.currentPersona, scanState.languageMismatch, scanState.mixedScript);
  scanState.lastScanResult = scorerResult;
  lastScanTimestamp = nowTimestamp();

  renderResults(scorerResult, scanState.geminiResponse, true, scanState.demoScenarioName);
}

async function init() {
  for (const s of STATES) {
    const node = document.getElementById(`state-${s}`);
    if (node) node.classList.add("hidden");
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
  const apiInput = document.getElementById("apikey-input");
  if (saveBtn) {
    saveBtn.addEventListener("click", async () => {
      try {
        const value = apiInput && typeof apiInput.value === "string" ? apiInput.value.trim() : "";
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
  if (scanBtn) scanBtn.addEventListener("click", doRealScan);

  const demoBtn = document.getElementById("btn-demo");
  if (demoBtn) demoBtn.addEventListener("click", runDemoCycle);

  const retryBtn = document.getElementById("btn-retry");
  if (retryBtn) retryBtn.addEventListener("click", () => showState("idle"));
}

document.addEventListener("DOMContentLoaded", () => {
  init().catch((err) => {
    console.error("[DPC] Popup init crashed.", err);
    setError("Popup crashed during startup.");
  });
});

