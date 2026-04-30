/* global globalThis */

const PERSONA_MULTIPLIERS = Object.freeze({
  general: Object.freeze({
    drip_pricing: 1.0,
    subscription_trap: 1.0,
    forced_action: 1.0,
    interface_interference: 1.0,
    trick_question: 1.0,
    false_urgency: 1.0,
    confirm_shaming: 1.0
  }),
  low_literacy: Object.freeze({
    drip_pricing: 1.4,
    subscription_trap: 1.5,
    forced_action: 1.3,
    interface_interference: 1.5,
    trick_question: 1.6,
    false_urgency: 1.2,
    confirm_shaming: 1.2
  }),
  elderly: Object.freeze({
    drip_pricing: 1.3,
    subscription_trap: 1.4,
    forced_action: 1.2,
    interface_interference: 1.4,
    trick_question: 1.5,
    false_urgency: 1.4,
    confirm_shaming: 1.5
  })
});

const VALID_PERSONAS = Object.freeze(["general", "low_literacy", "elderly"]);

/**
 * Returns the persona multiplier for a pattern id.
 * @param {string} persona
 * @param {string} patternId
 * @returns {number}
 */
function getPersonaMultiplier(persona, patternId) {
  const personaKey = VALID_PERSONAS.includes(persona) ? persona : "general";
  if (personaKey !== persona) {
    console.warn("[DPC] Invalid persona; defaulting to general:", persona);
  }

  const table = PERSONA_MULTIPLIERS[personaKey] || PERSONA_MULTIPLIERS.general;
  if (!table || typeof table !== "object") return 1.0;

  const v = table[patternId];
  if (typeof v !== "number") {
    console.warn("[DPC] Unknown patternId for persona multiplier; using 1.0:", patternId);
    return 1.0;
  }
  return v;
}

try {
  globalThis.__DPC_PERSONA_MULTIPLIERS = PERSONA_MULTIPLIERS;
  globalThis.__DPC_VALID_PERSONAS = VALID_PERSONAS;
  globalThis.__DPC_getPersonaMultiplier = getPersonaMultiplier;
} catch {
  // ignore
}

// Prompt 4 popup namespace export (append-only).
try {
  const w = typeof window !== "undefined" ? window : null;
  if (w) {
    w.__DPC = w.__DPC || {};
    w.__DPC.PERSONA_MULTIPLIERS = PERSONA_MULTIPLIERS;
    w.__DPC.VALID_PERSONAS = VALID_PERSONAS;
    w.__DPC.getPersonaMultiplier = getPersonaMultiplier;
  }
} catch {
  // ignore
}

// Also export for environments that support CommonJS (Node).
try {
  // eslint-disable-next-line no-undef
  if (typeof module !== "undefined" && module.exports) {
    // eslint-disable-next-line no-undef
    module.exports = { PERSONA_MULTIPLIERS, VALID_PERSONAS, getPersonaMultiplier };
  }
} catch {
  // ignore
}

