/* global globalThis */

const NORMALIZATION_CEILING = 145.6;

function round2(n) {
  return Math.round(n * 100) / 100;
}

function trafficLightFor(harmIndex) {
  if (harmIndex <= 25) return { level: "low", color: "#22c55e", emoji: "🟢", label: "Low Risk" };
  if (harmIndex <= 55) return { level: "caution", color: "#eab308", emoji: "🟡", label: "Caution" };
  if (harmIndex <= 79) return { level: "high", color: "#f97316", emoji: "🟠", label: "High Risk" };
  return { level: "critical", color: "#ef4444", emoji: "🔴", label: "Critical" };
}

/**
 * Calculates the Harm Index (0-100) and scoring breakdown.
 *
 * @param {Array<{pattern_id:string, confidence:number}>} patternsDetected
 * @param {string} persona
 * @param {boolean} languageMismatch
 * @param {boolean} mixedScript
 * @returns {{
 *  harmIndex:number,
 *  trafficLight:object,
 *  patternScores:Array<object>,
 *  topPattern:(string|null),
 *  boostMultiplier:number,
 *  filteredCount:number,
 *  persona:string,
 *  languageMultiplier:number
 * }}
 */
function calculateHarmIndex(patternsDetected, persona, languageMismatch, mixedScript) {
  const inputArray = Array.isArray(patternsDetected) ? patternsDetected : [];

  const VALID_PERSONAS = globalThis.__DPC_VALID_PERSONAS || ["general", "low_literacy", "elderly"];
  const usedPersona = VALID_PERSONAS.includes(persona) ? persona : "general";
  if (usedPersona !== persona) console.warn("[DPC] Invalid persona; defaulting to general:", persona);

  const languageMultiplier = mixedScript ? 1.3 : languageMismatch ? 1.2 : 1.0;

  let filteredCount = 0;

  // Step 1 — Confidence filtering + cap
  const filtered = [];
  for (const p of inputArray) {
    const conf = p && typeof p.confidence === "number" ? p.confidence : 0;
    if (conf < 0.3) {
      filteredCount += 1;
      continue;
    }
    filtered.push({
      ...p,
      confidence: Math.min(conf, 0.95)
    });
  }

  // Step 3 — Score each pattern
  /** @type {Array<any>} */
  const patternScores = [];
  for (const p of filtered) {
    const id = p && typeof p.pattern_id === "string" ? p.pattern_id : "";
    const info = typeof globalThis.__DPC_getPattern === "function" ? globalThis.__DPC_getPattern(id) : null;
    if (!info) {
      console.warn("[DPC] Unknown pattern_id; skipping:", id);
      continue;
    }

    const effectiveConfidence = Math.min(typeof p.confidence === "number" ? p.confidence : 0, 0.95);
    const personaMultiplier =
      typeof globalThis.__DPC_getPersonaMultiplier === "function"
        ? globalThis.__DPC_getPersonaMultiplier(usedPersona, id)
        : 1.0;
    const baseSeverity = Number(info.baseSeverity) || 0;

    const rawScoreExact = baseSeverity * personaMultiplier * languageMultiplier * effectiveConfidence;
    const rawScore = round2(rawScoreExact);

    patternScores.push({
      pattern_id: id,
      patternName: info.name,
      rawScore,
      baseSeverity,
      personaMultiplier,
      languageMultiplier,
      effectiveConfidence,
      explanation: `${info.name} scored ${rawScore} — severity ${baseSeverity}, ×${personaMultiplier} persona, ×${languageMultiplier} language, ×${effectiveConfidence} confidence`
    });
  }

  // Step 4 — Sum raw scores (rounded rawScore per spec)
  const linearSum = patternScores.reduce((sum, s) => sum + (typeof s.rawScore === "number" ? s.rawScore : 0), 0);

  // Step 5 — Non-linear boost
  const n = patternScores.length;
  let boostMultiplier = 1.0;
  if (n >= 4) boostMultiplier = 1.7;
  else if (n >= 3) boostMultiplier = 1.4;
  else if (n >= 2) boostMultiplier = 1.2;

  const boostedSum = linearSum * boostMultiplier;

  // Step 6 — Normalize
  const harmIndex = Math.min(100, Math.round((boostedSum / NORMALIZATION_CEILING) * 100));

  // Step 7 — Traffic light
  const trafficLight = trafficLightFor(harmIndex);

  // Step 8 — Top pattern (tie-break: higher baseSeverity, then first in patternsDetected)
  let topPattern = null;
  if (patternScores.length) {
    let best = patternScores[0];
    for (let i = 1; i < patternScores.length; i += 1) {
      const cur = patternScores[i];
      if (cur.rawScore > best.rawScore) {
        best = cur;
        continue;
      }
      if (cur.rawScore === best.rawScore) {
        if (cur.baseSeverity > best.baseSeverity) {
          best = cur;
        }
      }
    }
    topPattern = best.pattern_id || null;
  }

  return {
    harmIndex,
    trafficLight,
    patternScores,
    topPattern,
    boostMultiplier,
    filteredCount,
    persona: usedPersona,
    languageMultiplier
  };
}

// Optional global exposure for non-module environments.
try {
  globalThis.__DPC_NORMALIZATION_CEILING = NORMALIZATION_CEILING;
  globalThis.__DPC_calculateHarmIndex = calculateHarmIndex;
} catch {
  // ignore
}

// Also export for environments that support CommonJS (Node).
try {
  // eslint-disable-next-line no-undef
  if (typeof module !== "undefined" && module.exports) {
    // eslint-disable-next-line no-undef
    module.exports = { NORMALIZATION_CEILING, calculateHarmIndex };
  }
} catch {
  // ignore
}

