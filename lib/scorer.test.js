function assert(description, condition) {
  console.log(condition ? `[DPC TEST PASS] ${description}` : `[DPC TEST FAIL] ${description}`);
}

function pattern(id, confidence) {
  return {
    pattern_id: id,
    confidence,
    evidence: "e",
    element_description: "el",
    location_hint: "center",
    plain_explanation: "x",
    protective_action: "y",
    why_this_matters: "z"
  };
}

(() => {
  const calculateHarmIndex = globalThis.__DPC_calculateHarmIndex;
  if (typeof calculateHarmIndex !== "function") {
    console.log("[DPC TEST FAIL] scorer not loaded (globalThis.__DPC_calculateHarmIndex missing)");
    return;
  }

  // TEST 1: Empty patterns array
  {
    const result = calculateHarmIndex([], "general", false, false);
    assert("TEST 1 harmIndex === 0", result.harmIndex === 0);
    assert('TEST 1 trafficLight.level === "low"', result.trafficLight.level === "low");
    assert("TEST 1 topPattern === null", result.topPattern === null);
    assert("TEST 1 boostMultiplier === 1.0", result.boostMultiplier === 1.0);
  }

  // TEST 2: Single pattern — subscription_trap
  {
    const result = calculateHarmIndex([pattern("subscription_trap", 1.0)], "general", false, false);
    assert("TEST 2 harmIndex === 7", result.harmIndex === 7);
  }

  // TEST 3: trick_question, low_literacy, language mismatch (not mixed)
  {
    const result = calculateHarmIndex([pattern("trick_question", 0.85)], "low_literacy", true, false);
    assert("TEST 3 harmIndex === 9", result.harmIndex === 9);
  }

  // TEST 4: Confidence below threshold — filtered out
  {
    const result = calculateHarmIndex([pattern("drip_pricing", 0.25)], "general", false, false);
    assert("TEST 4 harmIndex === 0", result.harmIndex === 0);
    assert("TEST 4 filteredCount === 1", result.filteredCount === 1);
  }

  // TEST 5: Confidence capping
  {
    const result = calculateHarmIndex([pattern("drip_pricing", 0.99)], "general", false, false);
    assert("TEST 5 effectiveConfidence === 0.95", result.patternScores[0].effectiveConfidence === 0.95);
  }

  // TEST 6: 4-pattern boost
  {
    const result = calculateHarmIndex(
      [
        pattern("subscription_trap", 0.9),
        pattern("trick_question", 0.8),
        pattern("drip_pricing", 0.85),
        pattern("confirm_shaming", 0.7)
      ],
      "low_literacy",
      true,
      false
    );
    assert("TEST 6 harmIndex === 57", result.harmIndex === 57);
    assert('TEST 6 trafficLight.level === "high"', result.trafficLight.level === "high");
    assert("TEST 6 boostMultiplier === 1.7", result.boostMultiplier === 1.7);
  }

  // TEST 7: All 7 patterns at max — should cap at 100
  {
    const result = calculateHarmIndex(
      [
        pattern("drip_pricing", 0.95),
        pattern("subscription_trap", 0.95),
        pattern("forced_action", 0.95),
        pattern("interface_interference", 0.95),
        pattern("trick_question", 0.95),
        pattern("false_urgency", 0.95),
        pattern("confirm_shaming", 0.95)
      ],
      "low_literacy",
      false,
      true
    );
    assert("TEST 7 harmIndex === 100", result.harmIndex === 100);
  }

  // TEST 8: Invalid persona defaults to general
  {
    const result = calculateHarmIndex([pattern("confirm_shaming", 0.9)], "superuser", false, false);
    assert('TEST 8 persona === "general"', result.persona === "general");
  }

  // TEST 9: Unknown pattern_id skipped
  {
    const result = calculateHarmIndex([pattern("fake_pattern", 0.9)], "general", false, false);
    assert("TEST 9 harmIndex === 0", result.harmIndex === 0);
  }

  // TEST 10: Tie-breaking — confirm_shaming vs false_urgency at same rawScore
  // Arrange equal rawScore: 7*x == 6*y, choose x=0.6, y=0.7.
  {
    const result = calculateHarmIndex(
      [pattern("confirm_shaming", 0.7), pattern("false_urgency", 0.6)],
      "general",
      false,
      false
    );
    assert('TEST 10 topPattern === "false_urgency"', result.topPattern === "false_urgency");
  }
})();

