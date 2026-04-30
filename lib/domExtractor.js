(() => {
  /**
   * Extracts deterministic DOM signals + structured text for Gemini.
   * Runs in the page context (injected via chrome.scripting.executeScript).
   * Must return a plain JSON-serializable object.
   *
   * @returns {object}
   */
  function extractDOMSignals() {
    const safeDefault = {
      checkedCheckboxesCount: 0,
      totalCheckboxes: 0,
      preCheckedRatio: 0,
      buttons: [],
      inputs: [],
      labels: [],
      visibleTimers: 0,
      detectedScripts: {
        hasDevanagari: false,
        hasTamil: false,
        hasTelugu: false,
        hasBengali: false,
        hasLatin: false
      },
      legalKeywordsFound: [],
      pageTitle: "",
      pageUrl: "",
      extractedTexts: {
        bodyText: "",
        buttonTexts: [],
        labelTexts: [],
        placeholders: []
      }
    };

    try {
      const doc = typeof document !== "undefined" ? document : null;
      const win = typeof window !== "undefined" ? window : null;
      if (!doc || !win) return { ...safeDefault, extractionError: true, errorMessage: "No document/window available." };

      const trimAndLimit = (value, maxLen) => {
        const s = typeof value === "string" ? value.trim() : "";
        return s.length > maxLen ? s.slice(0, maxLen) : s;
      };

      const bodyTextRaw = (() => {
        try {
          const body = doc.body;
          const t = body && typeof body.innerText === "string" ? body.innerText : "";
          return t.trim();
        } catch {
          return "";
        }
      })();

      const bodyText = trimAndLimit(bodyTextRaw, 3000);

      // Checkboxes
      const allCheckboxes = (() => {
        try {
          return doc.querySelectorAll ? doc.querySelectorAll('input[type="checkbox"]') : [];
        } catch {
          return [];
        }
      })();
      const checkedCheckboxes = (() => {
        try {
          return doc.querySelectorAll ? doc.querySelectorAll('input[type="checkbox"]:checked') : [];
        } catch {
          return [];
        }
      })();

      const totalCheckboxes = Number(allCheckboxes ? allCheckboxes.length : 0);
      const checkedCheckboxesCount = Number(checkedCheckboxes ? checkedCheckboxes.length : 0);
      const preCheckedRatio = totalCheckboxes > 0 ? Number(checkedCheckboxesCount / totalCheckboxes) : 0;

      // Buttons and button-like anchors
      const buttonEls = (() => {
        try {
          return doc.querySelectorAll ? Array.from(doc.querySelectorAll("button")) : [];
        } catch {
          return [];
        }
      })();

      const anchorLikeButtons = (() => {
        try {
          if (!doc.querySelectorAll) return [];
          const candidates = Array.from(
            doc.querySelectorAll('a[role="button"], a.btn, a.button, a[class*="btn"], a[class*="button"], a[onclick]')
          );
          return candidates;
        } catch {
          return [];
        }
      })();

      const primaryClassHints = [
        "primary",
        "submit",
        "proceed",
        "continue",
        "cta",
        "main",
        "accept",
        "confirm",
        "green",
        "blue"
      ];

      const buttons = [...buttonEls, ...anchorLikeButtons]
        .map((el) => {
          const text = trimAndLimit((el && el.innerText) || "", 80);
          const className = trimAndLimit((el && el.className) || "", 200);
          const classLower = className.toLowerCase();
          const isPrimaryGuess =
            primaryClassHints.some((hint) => classLower.includes(hint)) ||
            primaryClassHints.some((hint) => text.toLowerCase().includes(hint));
          return { text, className, isPrimaryGuess: Boolean(isPrimaryGuess) };
        })
        .filter((b) => typeof b.text === "string" && typeof b.className === "string");

      // Inputs
      const inputEls = (() => {
        try {
          return doc.querySelectorAll ? Array.from(doc.querySelectorAll("input")) : [];
        } catch {
          return [];
        }
      })();

      const inputs = inputEls
        .map((el) => {
          const type = trimAndLimit((el && el.getAttribute && el.getAttribute("type")) || (el && el.type) || "text", 40);
          const required = Boolean(el && "required" in el ? el.required : false);
          const placeholder = trimAndLimit((el && el.getAttribute && el.getAttribute("placeholder")) || "", 100);
          return { type, required, placeholder };
        })
        .slice(0, 20);

      // Labels
      const labelEls = (() => {
        try {
          return doc.querySelectorAll ? Array.from(doc.querySelectorAll("label")) : [];
        } catch {
          return [];
        }
      })();
      const labels = labelEls
        .map((el) => trimAndLimit((el && el.innerText) || "", 60))
        .filter((t) => t.length > 0)
        .slice(0, 30);

      // Visible timers
      const timerRegex = /\d{1,2}:\d{2}/;
      const visibleTimers = (() => {
        try {
          if (!doc.querySelectorAll) return 0;
          const els = Array.from(doc.querySelectorAll("body *"));
          let count = 0;
          for (const el of els) {
            const t = typeof el.innerText === "string" ? el.innerText.trim() : "";
            if (t && t.length <= 50 && timerRegex.test(t)) count += 1;
          }
          return Number(count);
        } catch {
          return 0;
        }
      })();

      // Script/language detection
      const detectedScripts = {
        hasDevanagari: /[\u0900-\u097F]/.test(bodyTextRaw),
        hasTamil: /[\u0B80-\u0BFF]/.test(bodyTextRaw),
        hasTelugu: /[\u0C00-\u0C7F]/.test(bodyTextRaw),
        hasBengali: /[\u0980-\u09FF]/.test(bodyTextRaw),
        hasLatin: /[A-Za-z]/.test(bodyTextRaw)
      };

      // Legal keywords
      const legalKeywords = [
        "terms",
        "conditions",
        "consent",
        "privacy",
        "agree",
        "authorize",
        "hereby",
        "pursuant",
        "notwithstanding"
      ];
      const bodyLower = bodyTextRaw.toLowerCase();
      const legalKeywordsFound = legalKeywords.filter((kw) => bodyLower.includes(kw));

      // extractedTexts (structured)
      const buttonTexts = buttonEls
        .map((el) => trimAndLimit((el && el.innerText) || "", 60))
        .filter((t) => t.length > 0)
        .slice(0, 20);
      const placeholders = inputs.map((i) => i.placeholder).slice(0, 20);

      const pageTitle = trimAndLimit(typeof doc.title === "string" ? doc.title : "", 100);
      const pageUrl = trimAndLimit(win.location && typeof win.location.href === "string" ? win.location.href : "", 200);

      return {
        checkedCheckboxesCount,
        totalCheckboxes,
        preCheckedRatio,
        buttons,
        inputs,
        labels,
        visibleTimers,
        detectedScripts,
        detectedLanguages: detectedScripts,
        legalKeywordsFound: Array.from(new Set(legalKeywordsFound)),
        pageTitle,
        pageUrl,
        extractedTexts: {
          bodyText,
          buttonTexts,
          buttons: buttonTexts,
          labelTexts: labels,
          labels,
          placeholders
        }
      };
    } catch (err) {
      const message =
        err && typeof err === "object" && "message" in err ? String(err.message) : "Unknown extraction error.";
      return { ...safeDefault, extractionError: true, errorMessage: message };
    }
  }

  try {
    // Export for background/service worker caller.
    window.__DPC_extractDOM = extractDOMSignals;
  } catch {
    // Ignore: window may not be writable in rare contexts.
  }
})();

