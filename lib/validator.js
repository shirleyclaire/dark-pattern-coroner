/* global globalThis */

/**
 * @typedef {Object} ValidatedGeminiResult
 * @property {boolean} isValid
 * @property {null|Object} sanitized
 * @property {string[]} warnings
 */

/**
 * Valid pattern ids for V1 scope.
 * @type {ReadonlyArray<string>}
 */
const VALID_PATTERN_IDS = Object.freeze([
  "forced_action",
  "drip_pricing",
  "interface_interference",
  "trick_question",
  "subscription_trap",
  "confirm_shaming",
  "false_urgency"
]);

function isPlainObject(value) {
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function clamp01(n) {
  if (Number.isNaN(n)) return 0;
  if (n < 0) return 0;
  if (n > 1) return 1;
  return n;
}

/**
 * Validates and sanitizes the raw Gemini JSON response.
 *
 * NOTE: We enforce the product rule "ignore patterns with confidence < 0.3"
 * here (validator layer), so downstream modules never see low-confidence items.
 *
 * @param {any} raw
 * @returns {ValidatedGeminiResult}
 */
function validateGeminiResponse(raw) {
  if (!isPlainObject(raw)) {
    return { isValid: false, sanitized: null, warnings: ["Invalid response structure"] };
  }

  /** @type {string[]} */
  const warnings = [];

  const page_language = typeof raw.page_language === "string" && raw.page_language.trim() ? raw.page_language.trim() : "unknown";
  if (page_language === "unknown" && raw.page_language !== undefined) warnings.push("page_language was invalid; defaulted to unknown");

  const language_mismatch = typeof raw.language_mismatch === "boolean" ? raw.language_mismatch : false;
  if (typeof raw.language_mismatch !== "boolean" && raw.language_mismatch !== undefined) warnings.push("language_mismatch was invalid; defaulted to false");

  const mismatch_description =
    raw.mismatch_description === null
      ? null
      : typeof raw.mismatch_description === "string"
        ? raw.mismatch_description.trim()
        : null;
  if (raw.mismatch_description !== undefined && raw.mismatch_description !== null && typeof raw.mismatch_description !== "string") {
    warnings.push("mismatch_description was invalid; defaulted to null");
  }

  const no_patterns_found = typeof raw.no_patterns_found === "boolean" ? raw.no_patterns_found : false;
  if (typeof raw.no_patterns_found !== "boolean" && raw.no_patterns_found !== undefined) warnings.push("no_patterns_found was invalid; defaulted to false");

  const patternsArray = Array.isArray(raw.patterns_detected) ? raw.patterns_detected : [];
  if (!Array.isArray(raw.patterns_detected) && raw.patterns_detected !== undefined) warnings.push("patterns_detected was invalid; defaulted to []");

  const allowedLocations = new Set([
    "top-left",
    "top-right",
    "center",
    "bottom-left",
    "bottom-right",
    "full-width"
  ]);

  /** @type {any[]} */
  const cleaned = [];
  const seen = new Set();

  for (const item of patternsArray) {
    if (!isPlainObject(item)) {
      warnings.push("Removed non-object pattern item");
      continue;
    }

    const pattern_id = typeof item.pattern_id === "string" ? item.pattern_id.trim() : "";
    if (!VALID_PATTERN_IDS.includes(pattern_id)) {
      warnings.push(`Removed invalid pattern_id: ${pattern_id || "(missing)"}`);
      continue;
    }
    if (seen.has(pattern_id)) {
      warnings.push(`Removed duplicate pattern_id: ${pattern_id}`);
      continue;
    }

    // Confidence handling
    let confidence = item.confidence;
    let confidenceDefaulted = false;
    if (typeof confidence !== "number") {
      confidence = 0.5;
      confidenceDefaulted = true;
      warnings.push(`confidence defaulted for ${pattern_id}`);
    }
    confidence = clamp01(Number(confidence));

    // Enforce ignore patterns with confidence < 0.3 (product rule)
    if (confidence < 0.3) {
      warnings.push(`Removed low-confidence pattern (<0.3): ${pattern_id}`);
      continue;
    }

    // Evidence
    let evidence = typeof item.evidence === "string" ? item.evidence.trim() : "";
    let evidenceDefaulted = false;
    if (!evidence) {
      evidence = "No specific evidence provided";
      evidenceDefaulted = true;
      warnings.push(`evidence defaulted for ${pattern_id}`);
    }

    const element_description =
      typeof item.element_description === "string" && item.element_description.trim()
        ? item.element_description.trim()
        : "Element not described";
    if (element_description === "Element not described") warnings.push(`element_description defaulted for ${pattern_id}`);

    const location_hint =
      typeof item.location_hint === "string" && allowedLocations.has(item.location_hint.trim())
        ? item.location_hint.trim()
        : "full-width";
    if (location_hint === "full-width" && item.location_hint !== undefined && item.location_hint !== "full-width") {
      warnings.push(`location_hint defaulted for ${pattern_id}`);
    }

    const plain_explanation =
      typeof item.plain_explanation === "string" && item.plain_explanation.trim()
        ? item.plain_explanation.trim()
        : "This pattern may affect your experience.";
    if (plain_explanation === "This pattern may affect your experience.") warnings.push(`plain_explanation defaulted for ${pattern_id}`);

    const protective_action =
      typeof item.protective_action === "string" && item.protective_action.trim()
        ? item.protective_action.trim()
        : "Review this section carefully before proceeding.";
    if (protective_action === "Review this section carefully before proceeding.") warnings.push(`protective_action defaulted for ${pattern_id}`);

    const why_this_matters =
      typeof item.why_this_matters === "string" && item.why_this_matters.trim()
        ? item.why_this_matters.trim()
        : "This could lead to unintended commitments.";
    if (why_this_matters === "This could lead to unintended commitments.") warnings.push(`why_this_matters defaulted for ${pattern_id}`);

    const out = {
      pattern_id,
      confidence,
      evidence,
      element_description,
      location_hint,
      plain_explanation,
      protective_action,
      why_this_matters
    };

    if (confidenceDefaulted) out.confidenceDefaulted = true;
    if (evidenceDefaulted) out.evidenceDefaulted = true;

    cleaned.push(out);
    seen.add(pattern_id);

    if (cleaned.length >= 7) {
      if (patternsArray.length > 7) warnings.push("patterns_detected truncated to max 7");
      break;
    }
  }

  return {
    isValid: true,
    sanitized: {
      page_language,
      language_mismatch,
      mismatch_description,
      patterns_detected: cleaned,
      no_patterns_found
    },
    warnings
  };
}

// Make available to MV3 service worker via importScripts().
try {
  globalThis.__DPC_VALID_PATTERN_IDS = VALID_PATTERN_IDS;
  globalThis.__DPC_validateGeminiResponse = validateGeminiResponse;
} catch {
  // ignore
}

