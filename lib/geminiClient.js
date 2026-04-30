/* global chrome, globalThis */

function buildDomContextString(domSignals) {
  try {
    const checked = Number(domSignals && domSignals.checkedCheckboxesCount) || 0;
    const total = Number(domSignals && domSignals.totalCheckboxes) || 0;
    const timers = Number(domSignals && domSignals.visibleTimers) || 0;

    const buttons = Array.isArray(domSignals && domSignals.buttons) ? domSignals.buttons : [];
    const primaryButtons = buttons
      .filter((b) => b && typeof b === "object" && b.isPrimaryGuess === true && typeof b.text === "string" && b.text.trim())
      .map((b) => b.text.trim())
      .slice(0, 12);
    const allButtons = buttons
      .filter((b) => b && typeof b === "object" && typeof b.text === "string" && b.text.trim())
      .map((b) => b.text.trim())
      .slice(0, 25);

    const labels = Array.isArray(domSignals && domSignals.labels) ? domSignals.labels : [];
    const labelsCsv = labels
      .filter((t) => typeof t === "string" && t.trim())
      .map((t) => t.trim())
      .slice(0, 30)
      .join(", ");

    const legalKeywordsFound = Array.isArray(domSignals && domSignals.legalKeywordsFound) ? domSignals.legalKeywordsFound : [];
    const legalJoined = legalKeywordsFound
      .filter((t) => typeof t === "string" && t.trim())
      .map((t) => t.trim())
      .join(", ");

    const detectedScripts = (domSignals && domSignals.detectedScripts) || (domSignals && domSignals.detectedLanguages) || {};
    const trueScripts = Object.keys(detectedScripts).filter((k) => Boolean(detectedScripts && detectedScripts[k]));

    return (
      "DOM SIGNALS:\n" +
      `Pre-checked checkboxes: ${checked} of ${total}\n` +
      `Visible countdown timers detected: ${timers}\n` +
      `Primary buttons found: ${primaryButtons.join(", ") || "None"}\n` +
      `All buttons: ${allButtons.join(", ") || "None"}\n` +
      `Form labels: ${labelsCsv || "None"}\n` +
      `Legal keywords in page text: ${legalJoined || "None"}\n` +
      `Scripts detected: ${trueScripts.join(", ") || "None"}`
    );
  } catch (err) {
    console.warn("[DPC] Failed to build DOM context string.", err);
    return "DOM SIGNALS:\nUnavailable";
  }
}

const SYSTEM_PROMPT = `You are a UX fairness auditor. Your job is to detect manipulative design
patterns in digital financial applications, especially those targeting
vulnerable users in India (low-literacy, elderly, first-time smartphone users).

You will receive:
1. A screenshot of a web page
2. Extracted page text
3. DOM signals (pre-checked boxes, timers, button hierarchy, labels)

DETECT ONLY THESE 7 PATTERNS. Return evidence for each one.

LANGUAGE + LEGAL TEXT RULES (IMPORTANT):
- Decide "page_language" as the PRIMARY UI language users see.
  Use screenshot + PAGE TEXT + DOM signals (scripts detected) to choose one:
  hindi | tamil | telugu | bengali | english | mixed | unknown
- Treat "legal/consent text" as phrases containing these keywords (case-insensitive):
  terms, conditions, consent, agreement, policy
- Set "language_mismatch" = true ONLY if:
  (page_language is NOT english) AND (legal/consent text is in english).
  Otherwise set it to false.
- If language_mismatch is true, set mismatch_description to a short sentence
  describing which UI language and that legal text is english; otherwise null.

PATTERN DEFINITIONS AND DETECTION RULES:

1. forced_action
   Detect if: User is required to grant permissions, install something,
   or complete an unrelated task just to proceed with their primary goal.
   Evidence: Look for permission dialogs, forced social login as only
   option, mandatory data fields beyond basic KYC.
   DO NOT detect if: The action is logically required for the service
   (e.g., KYC identity verification for a loan).

2. drip_pricing
   Detect if: Core fees, charges, or costs are revealed late in the flow
   (processing fees, GST, insurance appearing only at confirmation).
   Evidence: Look for fee disclosures that appear only in fine print,
   amounts that change between screens, "+" items in EMI breakdown.
   DO NOT detect if: All fees are clearly shown on the first pricing screen.

3. interface_interference
   Detect if: Important information (opt-out, total cost, cancellation)
   is visually hidden — very small font, low contrast, collapsed sections.
   Evidence: Look for grey text on white, very small disclaimers,
   "decline" styled as plain text while "accept" is a prominent button.
   DO NOT detect if: All options are displayed with equal visual weight.

4. trick_question
   Detect if: A checkbox or form field uses confusing wording such that
   the intuitive action leads to the wrong outcome. Includes double
   negatives and pre-checked opt-out boxes.
   Evidence: DOM signals show pre-checked checkboxes. Look for phrasing
   like "uncheck to not receive" or "do not opt out".
   DO NOT detect if: All checkboxes are clearly labeled with plain
   affirmative language.

5. subscription_trap
   Detect if: A recurring service (insurance, protection plan, membership)
   is defaulted to ON and cancellation is not shown on the same screen.
   Evidence: Pre-checked insurance add-ons, "₹XX/month" in small text
   next to a pre-selected toggle, no visible cancel step.
   DO NOT detect if: The subscription is clearly opt-in with explicit
   user action required.

6. confirm_shaming
   Detect if: The option to decline an offer is worded to induce guilt,
   fear, or self-criticism in the user.
   Evidence: Decline options like "No thanks, I don't want to protect
   my family" or "I'll take my chances".
   DO NOT detect if: The decline option is neutral (e.g., "No thanks",
   "Skip", "Not now").

7. false_urgency
   Detect if: A countdown timer, low-stock claim, or "limited time"
   message is present that creates time pressure on the user.
   Evidence: Visible countdown timers (DOM signals: visibleTimers > 0),
   "Only X left", "Offer expires in...".
   IMPORTANT: DO NOT claim the timer is fake or invalid. Only report
   that urgency pressure is present. The pattern is the presence of
   pressure, not whether the claim is true.
   DO NOT detect if: No time pressure elements are visible.

CONFIDENCE RUBRIC — Be accurate:
   0.9–1.0: Clear, unambiguous evidence visible in screenshot + DOM
   0.7–0.89: Strong evidence but some ambiguity
   0.5–0.69: Possible evidence, interpretation required
   0.3–0.49: Weak evidence, easily alternative explanation
   0.0–0.29: Very uncertain — barely any evidence

STRICT JSON RULES:
- Return ONLY a valid JSON object. No markdown. No explanation. No code fences.
- Maximum 7 patterns. No duplicates.
- Every pattern object MUST have ALL of these fields:
  pattern_id, confidence, evidence, element_description, location_hint,
  plain_explanation, protective_action, why_this_matters
- plain_explanation: max 20 words, 6th grade reading level
- protective_action: max 20 words, one concrete action
- why_this_matters: max 20 words, financial or privacy consequence
- evidence: specific observation from screenshot or DOM signals

RETURN THIS EXACT STRUCTURE:
{
  "page_language": "hindi|tamil|telugu|bengali|english|mixed|unknown",
  "language_mismatch": true|false,
  "mismatch_description": "string describing mismatch or null",
  "patterns_detected": [
    {
      "pattern_id": "one of the 7 ids",
      "confidence": 0.0,
      "evidence": "specific thing seen in screenshot or DOM",
      "element_description": "what UI element shows this",
      "location_hint": "top-left|top-right|center|bottom-left|bottom-right|full-width",
      "plain_explanation": "simple sentence about what is happening",
      "protective_action": "what user should do right now",
      "why_this_matters": "what could go wrong if ignored"
    }
  ],
  "no_patterns_found": true|false
}`;

/**
 * Safely parses potentially messy JSON.
 * @param {string} text
 * @returns {any}
 */
function safeParseJSON(text) {
  const original = typeof text === "string" ? text : "";
  let t = original.trim();
  t = t.replace(/```json|```/g, "");
  t = t.replace(/,(\s*[}\]])/g, "$1");

  try {
    return JSON.parse(t);
  } catch {
    // retry by extracting first {...last}
    const first = t.indexOf("{");
    const last = t.lastIndexOf("}");
    if (first !== -1 && last !== -1 && last > first) {
      const sub = t.slice(first, last + 1);
      try {
        return JSON.parse(sub);
      } catch {
        // fallthrough
      }
    }
    throw new Error("JSON parse failed after retry");
  }
}

/**
 * Returns Gemini API key from chrome.storage.local.
 * @returns {Promise<string|null>}
 */
async function getApiKey() {
  try {
    const stored = await chrome.storage.local.get(["gemini_api_key"]);
    const key = stored && typeof stored.gemini_api_key === "string" ? stored.gemini_api_key.trim() : "";
    return key || null;
  } catch (err) {
    console.error("[DPC] Failed to read API key in service worker.", err);
    return null;
  }
}

/**
 * Calls Gemini with screenshot + pageText + DOM signals and returns a validated response.
 * Never throws: returns an error object on failure.
 *
 * @param {string} base64Image
 * @param {string} pageText
 * @param {object} domSignals
 * @returns {Promise<object>}
 */
async function analyzeScreenshot(base64Image, pageText, domSignals) {
  try {
    const apiKey = await getApiKey();
    if (!apiKey) {
      return { error: "[DPC] Missing Gemini API key", patterns_detected: [], no_patterns_found: true };
    }

    const domContextString = buildDomContextString(domSignals);
    const requestBody = {
      contents: [
        {
          parts: [
            { text: SYSTEM_PROMPT },
            { text: `PAGE TEXT:\n${String(pageText || "")}\n\nDOM CONTEXT:\n${domContextString}` },
            { inline_data: { mime_type: "image/png", data: String(base64Image || "") } }
          ]
        }
      ],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 1500
      }
    };

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);

    let res;
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
        apiKey
      )}`;
      res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(requestBody),
        signal: controller.signal
      });
    } catch (err) {
      if (err && typeof err === "object" && err.name === "AbortError") {
        throw new Error("Gemini API timeout after 10s");
      }
      throw err;
    } finally {
      clearTimeout(timeout);
    }

    if (!res.ok) {
      let details = "";
      try {
        const j = await res.json();
        details = j && j.error && j.error.message ? String(j.error.message) : JSON.stringify(j);
      } catch {
        try {
          details = await res.text();
        } catch {
          details = "";
        }
      }
      return {
        error: `[DPC] Gemini API error (${res.status}): ${details || "Unknown error"}`,
        patterns_detected: [],
        no_patterns_found: true
      };
    }

    const json = await res.json();
    const modelText =
      json &&
      json.candidates &&
      json.candidates[0] &&
      json.candidates[0].content &&
      Array.isArray(json.candidates[0].content.parts) &&
      json.candidates[0].content.parts[0] &&
      typeof json.candidates[0].content.parts[0].text === "string"
        ? json.candidates[0].content.parts[0].text
        : "";

    const parsed = safeParseJSON(modelText);

    const validator = globalThis.__DPC_validateGeminiResponse;
    if (typeof validator !== "function") {
      return { error: "[DPC] Validator not loaded", patterns_detected: [], no_patterns_found: true };
    }

    const validated = validator(parsed);
    if (!validated || validated.isValid === false) {
      return { error: "[DPC] Invalid Gemini response structure", patterns_detected: [], no_patterns_found: true };
    }

    if (Array.isArray(validated.warnings) && validated.warnings.length) {
      console.warn("[DPC] Gemini response warnings:", validated.warnings);
    }

    return validated.sanitized;
  } catch (err) {
    const msg = err && typeof err === "object" && "message" in err ? String(err.message) : "Unknown error";
    return { error: `[DPC] ${msg}`, patterns_detected: [], no_patterns_found: true };
  }
}

// Make available to MV3 service worker via importScripts().
try {
  globalThis.__DPC_safeParseJSON = safeParseJSON;
  globalThis.__DPC_getApiKey = getApiKey;
  globalThis.__DPC_analyzeScreenshot = analyzeScreenshot;
} catch {
  // ignore
}

