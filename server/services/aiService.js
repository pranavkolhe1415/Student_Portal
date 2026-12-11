/**
 * Modular AI Enhancement Service
 * Supports local Ollama LLM & Whisper ASR endpoints via environment variables,
 * with a deterministic, high-signal structured analyzer fallback when offline.
 */

const AI_PROVIDER = (process.env.AI_PROVIDER || 'fallback').toLowerCase();
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://localhost:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'llama3.2';
const WHISPER_URL = process.env.WHISPER_URL || 'http://localhost:9000/asr';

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

  // Deterministic heuristic analyzer fallback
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

/**
 * Summarizes Meeting Minutes (MOM) from discussion points, action items, and attendees.
 */
async function summarizeMeetingMinutes({ title, agenda, discussionPoints = [], actionItems = [], joinedCount = 0, totalInvited = 0 }) {
  const pointsText = discussionPoints.map((p, idx) => `${idx + 1}. ${p.text} (${p.authorName})`).join('\n');
  const actionsText = actionItems
    .map((a, idx) => `${idx + 1}. ${a.title} — Owner: ${a.ownerName} [${a.completed ? 'Done' : 'Open'}]`)
    .join('\n');

  if (AI_PROVIDER === 'ollama') {
    try {
      const prompt = `Summarize these Meeting Minutes into 3-4 crisp executive sentences highlighting key decisions and next steps.
Meeting: ${title}
Agenda: ${agenda}
Attendance: ${joinedCount}/${totalInvited}
Discussion Points:\n${pointsText || 'None'}
Action Items:\n${actionsText || 'None'}`;
      const raw = await callOllama(prompt);
      if (raw.trim()) {
        return {
          aiSummary: raw.trim(),
          provider: `ollama:${OLLAMA_MODEL}`,
        };
      }
    } catch (err) {
      console.warn('[AI] Ollama MOM summary fallback:', err.message);
    }
  }

  const openActions = actionItems.filter((a) => !a.completed).length;
  const doneActions = actionItems.length - openActions;
  const keyThemes = discussionPoints
    .slice(0, 3)
    .map((d) => d.text.replace(/\.$/, ''))
    .join('; ');

  const summary = [
    `Executive MOM Summary for "${title}" (${joinedCount}/${totalInvited} attendees joined).`,
    discussionPoints.length > 0
      ? `Key points covered: ${keyThemes}.`
      : `Agenda reviewed: ${agenda}.`,
    actionItems.length > 0
      ? `Tracked ${actionItems.length} action item(s) (${doneActions} completed, ${openActions} open).`
      : 'No pending action items recorded yet.',
  ].join(' ');

  return {
    aiSummary: summary,
    provider: 'structured-synthesizer (ollama/whisper-ready)',
  };
}

/**
 * Stub endpoint helper for Whisper audio transcription when WHISPER_URL is configured.
 */
async function transcribeMeetingAudio(audioBuffer, filename = 'meeting.wav') {
  if (AI_PROVIDER !== 'whisper' && !process.env.WHISPER_URL) {
    return { transcript: '', provider: 'whisper-unconfigured' };
  }
  const form = new FormData();
  form.append('audio_file', new Blob([audioBuffer]), filename);
  const res = await fetch(`${WHISPER_URL}?output=json`, { method: 'POST', body: form });
  if (!res.ok) throw new Error(`Whisper returned ${res.status}`);
  const data = await res.json();
  return { transcript: data.text || '', provider: 'whisper' };
}

module.exports = {
  analyzeProblemStatement,
  summarizeMeetingMinutes,
  transcribeMeetingAudio,
};
