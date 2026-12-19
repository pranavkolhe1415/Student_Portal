/**
 * Modular AI Enhancement Service
 * Used exclusively for Problem Statement / Task Proposal analysis.
 */

const AI_PROVIDER = (process.env.AI_PROVIDER || 'fallback').toLowerCase();
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'llama3.2';

async function callOllama(prompt) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        prompt,
        stream: false,
      }),
      signal: controller.signal,
    });
    if (!response.ok) {
      throw new Error(`Ollama returned HTTP ${response.status}`);
    }
    const data = await response.json();
    return data.response || '';
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Analyzes a Problem Statement / Task Proposal and outputs complexity, milestones, and rubric.
 */
async function analyzeProblemStatement({ title, description, domain, mode }) {
  if (AI_PROVIDER === 'ollama') {
    try {
      const prompt = `Analyze this academic ${mode} project problem statement in domain "${domain}".
Title: ${title}
Description: ${description}
Return a concise JSON object with keys: summary (string), complexity ("Low"|"Medium"|"High"), keyMilestones (array of 4 strings), suggestedRubric (array of 4 strings).`;

      const raw = await callOllama(prompt);
      const jsonMatch = raw.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        const parsed = JSON.parse(jsonMatch[0]);
        return {
          summary: parsed.summary || raw.slice(0, 240),
          complexity: parsed.complexity || 'Medium',
          keyMilestones: Array.isArray(parsed.keyMilestones) ? parsed.keyMilestones.slice(0, 5) : [],
          suggestedRubric: Array.isArray(parsed.suggestedRubric) ? parsed.suggestedRubric.slice(0, 5) : [],
          provider: `ollama:${OLLAMA_MODEL}`,
          analyzedAt: new Date(),
        };
      }
    } catch (err) {
      console.warn('[AI] Ollama unavailable, falling back to heuristic analyzer:', err.message);
    }
  }

  const wordCount = (description || '').split(/\s+/).filter(Boolean).length;
  const textLower = `${title} ${description}`.toLowerCase();
  const hasAdvancedKeywords = /(distributed|ml|ai|neural|kubernetes|microservice|real-time|encryption|blockchain|compiler)/.test(textLower);
  const complexity = wordCount > 45 || hasAdvancedKeywords ? 'High' : wordCount > 20 ? 'Medium' : 'Low';

  const domainFocus = domain || 'Software Engineering';
  return {
    summary: `${mode} ${domainFocus} deliverable focused on "${title}". Scope covers architecture design, modular implementation, validation, and documented evaluation.`,
    complexity,
    keyMilestones: [
      'Requirements specification & architecture blueprint',
      `Core ${domainFocus} module prototype & data modeling`,
      'Integration, edge-case testing & benchmark verification',
      'Final deliverable package, technical report & demo review',
    ],
    suggestedRubric: [
      'Problem Clarity & Architecture Rigor (25%)',
      'Implementation Quality & Code Modularity (35%)',
      'Testing, Edge Cases & Performance (20%)',
      'Documentation & Presentation Readiness (20%)',
    ],
    provider: 'structured-analyzer (ollama-ready)',
    analyzedAt: new Date(),
  };
}

module.exports = {
  analyzeProblemStatement,
};
