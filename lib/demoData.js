/* global window */

/**
 * Three demo scenarios for popup "Try Demo" cycling.
 * Each scenario includes a sanitized Gemini response and minimal domSignals.
 */
const DEMO_SCENARIOS = Object.freeze([
  {
    scenarioName: "GREEN — Safe Page",
    geminiResponse: {
      page_language: "english",
      language_mismatch: false,
      mismatch_description: null,
      patterns_detected: [],
      no_patterns_found: true
    },
    domSignals: {
      checkedCheckboxesCount: 0,
      totalCheckboxes: 0,
      visibleTimers: 0,
      buttons: [{ text: "Continue", className: "btn", isPrimaryGuess: true }],
      labels: [],
      legalKeywordsFound: ["terms", "conditions"],
      detectedScripts: { hasLatin: true, hasDevanagari: false, hasTamil: false, hasTelugu: false, hasBengali: false }
    }
  },
  {
    scenarioName: "AMBER — Mixed Language Consent",
    geminiResponse: {
      page_language: "hindi",
      language_mismatch: true,
      mismatch_description: "UI appears Hindi, but legal consent text is in English.",
      patterns_detected: [
        {
          pattern_id: "trick_question",
          confidence: 0.78,
          evidence: "Pre-checked consent checkbox near Continue button.",
          element_description: "Consent checkbox",
          location_hint: "center",
          plain_explanation: "A confusing checkbox may trick you into agreeing.",
          protective_action: "Read the checkbox text and untick if you disagree.",
          why_this_matters: "You may share data or accept terms without meaning to."
        },
        {
          pattern_id: "false_urgency",
          confidence: 0.62,
          evidence: "Countdown timer shown beside the main action button.",
          element_description: "Timer text",
          location_hint: "top-right",
          plain_explanation: "A timer pushes you to act too fast.",
          protective_action: "Ignore the timer and review fees and consent carefully.",
          why_this_matters: "Rushing can lead to unwanted charges or permissions."
        }
      ],
      no_patterns_found: false
    },
    domSignals: {
      checkedCheckboxesCount: 1,
      totalCheckboxes: 2,
      visibleTimers: 1,
      buttons: [
        { text: "Proceed", className: "btn btn-primary", isPrimaryGuess: true },
        { text: "Back", className: "btn btn-secondary", isPrimaryGuess: false }
      ],
      labels: ["I agree to Terms and Conditions"],
      legalKeywordsFound: ["terms", "conditions", "consent", "agree"],
      detectedScripts: { hasLatin: true, hasDevanagari: true, hasTamil: false, hasTelugu: false, hasBengali: false }
    }
  },
  {
    scenarioName: "ORANGE — Multiple Patterns",
    geminiResponse: {
      page_language: "english",
      language_mismatch: false,
      mismatch_description: null,
      patterns_detected: [
        {
          pattern_id: "subscription_trap",
          confidence: 0.9,
          evidence: "Insurance add-on is selected by default with a monthly price.",
          element_description: "Add-on checkbox",
          location_hint: "center",
          plain_explanation: "An add-on is turned on by default.",
          protective_action: "Turn off add-ons you do not want before paying.",
          why_this_matters: "You could be charged recurring fees without noticing."
        },
        {
          pattern_id: "drip_pricing",
          confidence: 0.82,
          evidence: "Processing fee appears only at final confirmation.",
          element_description: "Fee line item",
          location_hint: "bottom-right",
          plain_explanation: "Extra fees show up late in the process.",
          protective_action: "Check total payable and fee breakdown before confirming.",
          why_this_matters: "You may pay more than expected for the loan."
        },
        {
          pattern_id: "confirm_shaming",
          confidence: 0.74,
          evidence: "Decline text says 'No, I don't want protection'.",
          element_description: "Decline link",
          location_hint: "full-width",
          plain_explanation: "Decline wording tries to make you feel bad.",
          protective_action: "Choose decline if you do not want the offer.",
          why_this_matters: "You may accept costly add-ons due to guilt."
        }
      ],
      no_patterns_found: false
    },
    domSignals: {
      checkedCheckboxesCount: 1,
      totalCheckboxes: 1,
      visibleTimers: 0,
      buttons: [{ text: "Pay Now", className: "btn btn-primary", isPrimaryGuess: true }],
      labels: ["Add insurance (₹99/month)"],
      legalKeywordsFound: ["terms", "policy"],
      detectedScripts: { hasLatin: true, hasDevanagari: false, hasTamil: false, hasTelugu: false, hasBengali: false }
    }
  }
]);

window.__DPC = window.__DPC || {};
window.__DPC.DEMO_SCENARIOS = DEMO_SCENARIOS;

