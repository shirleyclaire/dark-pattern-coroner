/* global globalThis */

/**
 * Dark Pattern metadata for V1.
 * Exposed via globalThis for MV3 non-module contexts.
 */

const PATTERNS = Object.freeze({
  drip_pricing: {
    id: "drip_pricing",
    name: "Drip Pricing",
    baseSeverity: 10,
    shortDescription: "Extra fees are revealed late, after you already feel committed.",
    uiSignals: [
      "Fees shown only in fine print near the final step",
      "EMI breakdown with hidden add-ons (insurance, GST, processing)",
      "Total payable changes between screens",
      "‘+’ expandable rows that reveal charges late"
    ],
    regulatoryNote: "RBI Digital Lending Guidelines (2022): requires transparent disclosure of all charges."
  },

  subscription_trap: {
    id: "subscription_trap",
    name: "Subscription Trap",
    baseSeverity: 10,
    shortDescription: "A recurring add-on is turned on by default and hard to cancel.",
    uiSignals: [
      "Insurance/protection plan pre-selected or toggle default ON",
      "Small recurring price text (₹/month) next to a checked option",
      "No clear cancellation/opt-out shown on the same screen",
      "Confirmation screen bundles add-on into the final amount"
    ],
    regulatoryNote: "CCPA (India): discourages deceptive default add-ons and hidden subscriptions."
  },

  forced_action: {
    id: "forced_action",
    name: "Forced Action",
    baseSeverity: 9,
    shortDescription: "You must do an unrelated action just to continue.",
    uiSignals: [
      "Mandatory permission prompts unrelated to core task",
      "Only option is forced sign-up / social login to proceed",
      "Extra data fields beyond necessary KYC with no skip",
      "Blocking modal requiring consent before viewing details"
    ],
    regulatoryNote: "DPDP Act (2023): consent must be free, informed, and specific—not coerced."
  },

  interface_interference: {
    id: "interface_interference",
    name: "Interface Interference",
    baseSeverity: 8,
    shortDescription: "Important info or choices are hidden using visual tricks.",
    uiSignals: [
      "Opt-out link looks disabled, tiny, or low-contrast",
      "Key fees shown in very small font or collapsed sections",
      "Decline option is plain text while accept is a bold CTA",
      "Critical terms hidden below scroll without cue"
    ],
    regulatoryNote: "RBI Digital Lending Guidelines (2022): requires clear, prominent disclosures to borrowers."
  },

  trick_question: {
    id: "trick_question",
    name: "Trick Question",
    baseSeverity: 8,
    shortDescription: "Confusing wording makes you agree by mistake.",
    uiSignals: [
      "Checkbox wording uses double negatives",
      "Pre-checked consent / opt-out boxes",
      "‘Uncheck to not receive…’ style phrasing",
      "Consent tied to unclear or bundled purposes"
    ],
    regulatoryNote: "DPDP Act (2023): consent must be unambiguous and understandable."
  },

  false_urgency: {
    id: "false_urgency",
    name: "False Urgency",
    baseSeverity: 7,
    shortDescription: "Timers or scarcity messages pressure you to decide quickly.",
    uiSignals: [
      "Visible countdown timer (e.g., 01:23) near CTA",
      "‘Offer ends soon’ or ‘Limited time’ banners",
      "Low-stock / limited slots messages",
      "Urgency copy repeated near payment or consent"
    ],
    regulatoryNote: "CCPA (India): targets misleading urgency claims that distort consumer choice."
  },

  confirm_shaming: {
    id: "confirm_shaming",
    name: "Confirm Shaming",
    baseSeverity: 6,
    shortDescription: "Declining is framed to make you feel guilty or scared.",
    uiSignals: [
      "Decline option insults or shames the user",
      "Fear-based decline text (e.g., ‘I’ll take my chances’)",
      "Decline copy implies irresponsibility",
      "Neutral decline option is hidden or softened"
    ],
    regulatoryNote: "CCPA (India): discourages manipulative wording that coerces consumer decisions."
  }
});

const PATTERN_IDS = Object.freeze(Object.keys(PATTERNS));

/**
 * Returns the pattern metadata for a known id.
 * @param {string} id
 * @returns {object|null}
 */
function getPattern(id) {
  if (!id || typeof id !== "string") return null;
  return PATTERNS[id] || null;
}

// Optional global exposure for non-module environments.
try {
  globalThis.__DPC_PATTERNS = PATTERNS;
  globalThis.__DPC_PATTERN_IDS = PATTERN_IDS;
  globalThis.__DPC_getPattern = getPattern;
} catch {
  // ignore
}

// Prompt 4 popup namespace export (append-only).
try {
  // eslint-disable-next-line no-undef
  const w = typeof window !== "undefined" ? window : null;
  if (w) {
    w.__DPC = w.__DPC || {};
    w.__DPC.PATTERNS = PATTERNS;
    w.__DPC.PATTERN_IDS = PATTERN_IDS;
    w.__DPC.getPattern = getPattern;
  }
} catch {
  // ignore
}

// Also export for environments that support CommonJS (Node).
try {
  // eslint-disable-next-line no-undef
  if (typeof module !== "undefined" && module.exports) {
    // eslint-disable-next-line no-undef
    module.exports = { PATTERNS, PATTERN_IDS, getPattern };
  }
} catch {
  // ignore
}

