/* global globalThis */

export const NORMALIZATION_CEILING = 145.6;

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
export function calculateHarmIndex(patternsDetected, persona, languageMismatch, mixedScript) {
  const inputArray = Array.isArray(patternsDetected) ? patternsDetected : [];

  const VALID_PERSONAS = globalThis.__DPC_VALID_PERSONAS || ["general", "low_literacy", "elderly"];
  const usedPersona = VALID_PERSONAS.includes(persona) ? persona : "general";
  if (usedPersona !== persona) console.warn("[DPC] Invalid persona; defaulting to general:", persona);

  const languageMultiplier = mixedScript ? 1.3 : languageMismatch ? 1.2 : 1.0;

  let filteredCount = 0;
  let skippedCount = 0;

  // Step 1–3 — Validate, filter by confidence, score (defensive)
  /** @type {Array<any>} */
  const patternScores = [];

  // Deterministic accumulation: ONLY rounded values are added to linearSum.
  let linearSum = 0;

  for (const p of inputArray) {
    // Strict input validation: invalid structure contributes to skippedCount only.
    if (!p || typeof p !== "object") {
      skippedCount += 1;
      continue;
    }

    const id = typeof p.pattern_id === "string" ? p.pattern_id : null;
    if (!id) {
      skippedCount += 1;
      continue;
    }

    const conf = typeof p.confidence === "number" ? p.confidence : null;
    if (conf === null) {
      skippedCount += 1;
      continue;
    }

    if (conf < 0.3) {
      filteredCount += 1;
      continue;
    }

    const effectiveConfidence = Math.min(conf, 0.95);

    const info = typeof globalThis.__DPC_getPattern === "function" ? globalThis.__DPC_getPattern(id) : null;
    if (!info) {
      console.warn("[DPC] Unknown pattern_id; skipping:", id);
      continue;
    }

    const personaMultiplier =
      typeof globalThis.__DPC_getPersonaMultiplier === "function"
        ? globalThis.__DPC_getPersonaMultiplier(usedPersona, id)
        : 1.0;
    const baseSeverity = Number(info.baseSeverity) || 0;

    const rawScoreExact = baseSeverity * personaMultiplier * languageMultiplier * effectiveConfidence;
    const rawScore = round2(rawScoreExact); // MUST round immediately

    // MANDATORY: accumulate ONLY the rounded value (deterministic)
    linearSum += rawScore;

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

  // Step 5 — Non-linear boost
  // Boost must reflect ONLY patterns that passed validation + confidence threshold + were scored.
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
    topPattern = best && best.pattern_id ? best.pattern_id : null;
  }

  return {
    harmIndex,
    trafficLight,
    patternScores,
    topPattern,
    boostMultiplier,
    filteredCount,
    skippedCount,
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

// Prompt 4 popup namespace export (append-only).
try {
  const w = typeof window !== "undefined" ? window : null;
  if (w) {
    w.__DPC = w.__DPC || {};
    w.__DPC.NORMALIZATION_CEILING = NORMALIZATION_CEILING;
    w.__DPC.calculateHarmIndex = calculateHarmIndex;
  }
} catch {
  // ignore
}

// NOTE: We intentionally do not add CommonJS exports here because this file is an ES module.

