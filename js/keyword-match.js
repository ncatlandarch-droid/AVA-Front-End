/* ============================================================
 * AVA V.4 Keyword Matching Engine — js/keyword-match.js
 * Think! Design and Planning, LLC · NC A&T State University
 *
 * Implements robust word-boundary matching for SITES v2 scoring:
 * - Word boundary enforcement (\b) so 'AI' never matches 'rain'/'drain'
 * - Inflectional suffix support (plurals -s/-es, past tense -ed, participles -ing)
 * - Exact multi-word phrase matching with flexible spacing/hyphenation
 * - Deduplication: each keyword counts at most ONCE per design iteration
 * - Cumulative prompt deduplication (identical repeated lines treated as one)
 * ============================================================ */

const KEYWORD_MATCH = {
  // Regex escape helper
  _escapeRegex(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  },

  // Build a boundary-aware regex for a single keyword
  buildRegex(kw) {
    if (!kw || typeof kw !== 'string') return null;
    const trimmed = kw.trim();
    if (!trimmed) return null;

    const esc = this._escapeRegex(trimmed);

    // 1. Strict Acronyms handling (AI, A.I., IoT, ADA, LED, EV, QR, USB, FSC)
    if (/^(ai|a\.i\.|iot|ada|led|ev|qr|usb|fsc)$/i.test(trimmed)) {
      if (/^a\.?i\.?$/i.test(trimmed)) {
        return /(?:\bai\b|\ba\.i\.(?!\w))/i;
      }
      return new RegExp(`\\b${esc}\\b`, 'i');
    }

    // 2. Single words: allow simple inflectional endings (-s, -es, -d, -ed, -ing)
    if (!/\s/.test(trimmed)) {
      if (/(?:ch|sh|x|s|z)$/i.test(trimmed)) {
        return new RegExp(`\\b${esc}(?:es|ed|ing)?\\b`, 'i');
      }
      if (/e$/i.test(trimmed)) {
        // Words ending in 'e' (shade -> shades, shaded, shading; pave -> paves, paved, paving)
        const stem = this._escapeRegex(trimmed.slice(0, -1));
        return new RegExp(`\\b(?:${esc}(?:s|d)?|${stem}ing)\\b`, 'i');
      }
      if (/(?:y)$/i.test(trimmed) && !/[aeiou]y$/i.test(trimmed)) {
        // Consonant + y (canopy -> canopies)
        const stem = this._escapeRegex(trimmed.slice(0, -1));
        return new RegExp(`\\b(?:${esc}(?:s|ing)?|${stem}ies)\\b`, 'i');
      }
      return new RegExp(`\\b${esc}(?:s|ed|ing)?\\b`, 'i');
    }

    // 3. Multi-word phrases: allow flexible spacing/hyphens and inflection on the final word
    const words = trimmed.split(/[\s-]+/).filter(Boolean);
    const pattern = words.map((w, idx) => {
      const escW = this._escapeRegex(w);
      if (idx === words.length - 1) {
        if (/(?:ch|sh|x|s|z)$/i.test(w)) return `${escW}(?:es|ed|ing)?`;
        if (/e$/i.test(w)) {
          const stem = this._escapeRegex(w.slice(0, -1));
          return `(?:${escW}(?:s|d)?|${stem}ing)`;
        }
        return `${escW}(?:s|ed|ing)?`;
      }
      return escW;
    }).join('[\\s-]+');

    return new RegExp(`\\b${pattern}\\b`, 'i');
  },

  // Find all unique keyword matches in a text block
  findMatches(text, keywordsList) {
    if (!text || !keywordsList || !Array.isArray(keywordsList)) return [];
    const normalizedText = String(text).toLowerCase();
    const matched = [];

    keywordsList.forEach(kw => {
      if (!kw) return;
      const rx = this.buildRegex(kw);
      if (rx && rx.test(normalizedText)) {
        matched.push(kw);
      }
    });

    return matched;
  },

  // Count unique keyword hits (each keyword counted at most once)
  countHits(text, keywordsList) {
    return this.findMatches(text, keywordsList).length;
  },

  // Deduplicate cumulative prompt lines so repeated submissions don't multiply points
  dedupePrompts(prompts) {
    if (!Array.isArray(prompts)) {
      return typeof prompts === 'string' ? [prompts] : [];
    }
    const seen = new Set();
    const result = [];
    prompts.forEach(p => {
      if (!p || typeof p !== 'string') return;
      const normalized = p.trim().toLowerCase().replace(/\s+/g, ' ');
      if (normalized && !seen.has(normalized)) {
        seen.add(normalized);
        result.push(p.trim());
      }
    });
    return result;
  },

  // Extract consolidated clean prompt text from state or array
  normalizePromptText(promptOrArray) {
    if (Array.isArray(promptOrArray)) {
      return this.dedupePrompts(promptOrArray).join('. ');
    }
    return String(promptOrArray || '').trim();
  }
};

if (typeof window !== 'undefined') {
  window.KEYWORD_MATCH = KEYWORD_MATCH;
}
if (typeof module !== 'undefined' && module.exports) {
  module.exports = KEYWORD_MATCH;
}
