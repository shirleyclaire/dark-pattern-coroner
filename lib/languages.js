/* global window */

/**
 * Detects language mismatch and mixed-script conditions for banner rendering.
 *
 * @param {object|null} geminiResponse
 * @param {object|null} domSignals
 * @returns {{ languageMismatch: boolean, mixedScript: boolean }}
 */
function detectLanguageMismatch(geminiResponse, domSignals) {
  try {
    const pageLanguage =
      geminiResponse && typeof geminiResponse.page_language === "string"
        ? geminiResponse.page_language.trim().toLowerCase()
        : "unknown";

    const scripts =
      (domSignals && domSignals.detectedScripts) ||
      (domSignals && domSignals.detectedLanguages) ||
      {};

    const hasLatin = Boolean(scripts && scripts.hasLatin);
    const hasNonLatin =
      Boolean(scripts && scripts.hasDevanagari) ||
      Boolean(scripts && scripts.hasTamil) ||
      Boolean(scripts && scripts.hasTelugu) ||
      Boolean(scripts && scripts.hasBengali);

    const mixedScript = Boolean(hasLatin && hasNonLatin);

    const legalKeywordsFound = Array.isArray(domSignals && domSignals.legalKeywordsFound)
      ? domSignals.legalKeywordsFound
      : [];
    const hasLegalKeywords = legalKeywordsFound.some((k) => typeof k === "string" && k.trim());

    // "Legal text is in English" proxy: presence of English legal keywords + Latin script.
    const legalTextEnglish = Boolean(hasLegalKeywords && hasLatin);

    // Per Prompt 4 rule (for banner): mismatch only if UI is NOT English and legal/consent text is English.
    const uiNotEnglish = pageLanguage !== "english";
    const languageMismatch = Boolean(uiNotEnglish && legalTextEnglish);

    return { languageMismatch, mixedScript };
  } catch {
    return { languageMismatch: false, mixedScript: false };
  }
}

window.__DPC = window.__DPC || {};
window.__DPC.detectLanguageMismatch = detectLanguageMismatch;

