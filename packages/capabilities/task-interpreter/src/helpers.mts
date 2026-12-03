/**
 * Extracts spokenSummary and compact facts from raw interpreter JSON output.
 */
export function parseInterpretedOutput(rawOutput: string): {
  spokenSummary: string;
  facts: string;
} {
  const trimmed = rawOutput.trim();
  let spokenSummary = '';
  let facts = '';

  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      const parsed = JSON.parse(trimmed.slice(start, end + 1)) as Record<string, unknown>;
      if (typeof parsed.spoken === 'string') {
        spokenSummary = parsed.spoken.trim();
      } else if (typeof parsed.spokenSummary === 'string') {
        spokenSummary = parsed.spokenSummary.trim();
      }
      if (typeof parsed.facts === 'string') {
        facts = parsed.facts.trim();
      }
    } catch {
      spokenSummary = '';
    }
  }

  if (!spokenSummary && trimmed) {
    spokenSummary = trimmed.slice(0, 600);
  }
  if (!facts) {
    facts = spokenSummary;
  }

  return { spokenSummary, facts };
}
