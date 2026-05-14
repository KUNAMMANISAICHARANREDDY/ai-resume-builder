const { GoogleGenerativeAI } = require('@google/generative-ai');
const pdfParse = require('pdf-parse');

/**
 * Strip markdown fences and parse JSON from model output.
 */
function extractJsonFromText(text) {
  if (!text || typeof text !== 'string') {
    throw new Error('Empty model response');
  }
  const trimmed = text.trim();
  const fence = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) {
    try {
      return JSON.parse(fence[1].trim());
    } catch (_) {
      /* continue */
    }
  }
  const start = trimmed.indexOf('{');
  const end = trimmed.lastIndexOf('}');
  if (start !== -1 && end > start) {
    return JSON.parse(trimmed.slice(start, end + 1));
  }
  throw new Error('Could not parse JSON from model output');
}

function buildPrompt(resumeJson, jobDescription) {
  return `You are an expert ATS Resume Optimizer and Career Coach.

I will give you:
The candidate's resume data (JSON format)
The Job Description they are applying for

Your task:
Give an ATS Score out of 100
List top 5-10 missing keywords from JD not in resume
List 5 specific suggestions to improve the resume
Regenerate a complete ATS-friendly resume in clean text format optimized for this specific job description
Add relevant keywords naturally into the experience descriptions
Rewrite bullet points using strong action verbs

IMPORTANT: Respond with ONLY valid JSON (no markdown, no backticks) using exactly these keys:
atsScore (number), missingKeywords (array of strings), suggestions (array of strings), optimizedResume (string)

Resume Data: ${JSON.stringify(resumeJson)}
Job Description: ${jobDescription}`;
}

/**
 * Model IDs change over time; unversioned "gemini-1.5-flash" often returns 404 on v1beta.
 * Default to 2.x Flash and try fallbacks. Override with GEMINI_MODEL in .env if needed.
 */
function getGeminiModelCandidates() {
  const envModel = (process.env.GEMINI_MODEL || '').trim();
  const defaults = [
    'gemini-2.0-flash',
    'gemini-2.0-flash-001',
    'gemini-1.5-flash-8b',
    'gemini-1.5-flash-002',
    'gemini-1.5-flash',
  ];
  const ordered = envModel ? [envModel, ...defaults] : defaults;
  return [...new Set(ordered)];
}

function isGeminiModelNotFound(err) {
  const msg = (err && (err.message || String(err))) || '';
  return (
    msg.includes('404') ||
    /not\s+found/i.test(msg) ||
    /is not supported for generateContent/i.test(msg)
  );
}

function isGeminiJsonModeUnsupported(err) {
  const msg = (err && (err.message || String(err))) || '';
  return /responseMimeType|response_mime_type|mimeType|invalid value|not supported.*json/i.test(msg);
}

function isGeminiRateLimited(err) {
  return isRateLimitedError(err);
}

function isRateLimitedError(err) {
  const msg = (err && (err.message || String(err))) || '';
  return msg.includes('429') || /resource_exhausted|quota|rate limit/i.test(msg);
}

/**
 * Runs generateContent and reads text safely (handles blocks / empty candidates).
 */
async function geminiGenerateText(model, prompt) {
  const result = await model.generateContent(prompt);
  const response = result.response;
  const feedback = response?.promptFeedback;
  if (feedback?.blockReason) {
    throw new Error(
      `Gemini blocked this request (${feedback.blockReason}). Try shortening the resume or job description, or reword sensitive content.`
    );
  }
  const candidates = response?.candidates;
  if (!candidates || candidates.length === 0) {
    throw new Error('Gemini returned no candidates (empty or filtered response).');
  }
  try {
    const text = response.text();
    if (typeof text !== 'string' || !text.trim()) {
      throw new Error('empty');
    }
    return text;
  } catch (err) {
    const finish = candidates[0]?.finishReason;
    throw new Error(
      `Gemini did not return usable text${finish ? ` (finish: ${finish})` : ''}. ${err.message || ''}`.trim()
    );
  }
}

/**
 * @returns {{ text: string, modelId: string }}
 */
async function callGemini(prompt) {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error('GEMINI_API_KEY is not configured');
  }

  const genAI = new GoogleGenerativeAI(key);
  const candidates = getGeminiModelCandidates();
  let lastError = null;

  outer: for (let mi = 0; mi < candidates.length; mi++) {
    const modelId = candidates[mi];
    const jsonModes = [true, false];

    for (let ji = 0; ji < jsonModes.length; ji++) {
      const useJson = jsonModes[ji];
      try {
        const generationConfig = {
          temperature: 0.35,
          maxOutputTokens: 8192,
        };
        if (useJson) {
          generationConfig.responseMimeType = 'application/json';
        }

        const model = genAI.getGenerativeModel({
          model: modelId,
          generationConfig,
        });

        const text = await geminiGenerateText(model, prompt);
        if (mi > 0 || ji > 0) {
          console.info(`Gemini: success with model="${modelId}" jsonMode=${useJson}`);
        }
        return { text, modelId };
      } catch (err) {
        lastError = err;

        if (isGeminiRateLimited(err)) {
          throw new Error(
            'Gemini rate limit or quota reached. Wait a minute, or switch to Groq / Hugging Face in the builder (add GROQ_API_KEY or HF_API_KEY in .env).'
          );
        }

        if (isGeminiModelNotFound(err)) {
          console.warn(`Gemini model "${modelId}" unavailable (${err.message}). Trying next model…`);
          continue outer;
        }

        if (useJson && isGeminiJsonModeUnsupported(err)) {
          console.warn(`Gemini JSON mode not supported for "${modelId}", retrying without JSON mode…`);
          continue;
        }

        if (ji < jsonModes.length - 1) {
          continue;
        }

        throw err;
      }
    }
  }

  if (lastError && isGeminiModelNotFound(lastError)) {
    throw new Error(
      `No Gemini model in the fallback list worked for your API key. ` +
        `Set GEMINI_MODEL in .env to a model from https://ai.google.dev/gemini-api/docs/models/gemini ` +
        `(tried: ${candidates.join(', ')}). Original: ${lastError.message}`
    );
  }

  throw lastError || new Error('Gemini: no model produced a response');
}

function extractHfGeneratedText(data) {
  if (Array.isArray(data) && data[0]?.generated_text) {
    return data[0].generated_text;
  }
  if (typeof data === 'object' && data && data.generated_text) {
    return data.generated_text;
  }
  if (typeof data === 'string') {
    return data;
  }
  return null;
}

async function hfPostJson(url, key, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const textBody = await res.text();
  let data;
  try {
    data = textBody ? JSON.parse(textBody) : {};
  } catch {
    data = { raw: textBody };
  }
  return { res, data, textBody };
}

/** HF serverless: only classic api-inference host (router hf-inference often returns "model not supported"). */
function getHfModelCandidates() {
  const single = (process.env.HF_MODEL || '').trim();
  if (single) return [single];
  return [
    'google/gemma-2-2b-it',
    'Qwen/Qwen2.5-1.5B-Instruct',
    'meta-llama/Llama-3.2-1B-Instruct',
    'meta-llama/Llama-3.2-3B-Instruct',
    'mistralai/Mistral-7B-Instruct-v0.2',
  ];
}

/**
 * @returns {{ text: string, modelId: string }}
 */
async function callHuggingFace(prompt) {
  const key = process.env.HF_API_KEY;
  if (!key) {
    throw new Error('HF_API_KEY is not configured');
  }

  const payload = {
    inputs: prompt,
    parameters: {
      max_new_tokens: 2048,
      return_full_text: false,
    },
  };

  const candidates = getHfModelCandidates();
  let lastErr = null;

  for (const modelId of candidates) {
    const url = `https://api-inference.huggingface.co/models/${modelId}`;
    try {
      const { res, data, textBody } = await hfPostJson(url, key, payload);

      if (res.status === 503) {
        throw new Error(
          `Hugging Face model is loading (503). Wait 45–60 seconds and retry. Tried: ${modelId}. ${String(textBody).slice(0, 160)}`
        );
      }

      if (!res.ok) {
        lastErr = new Error(`Hugging Face (${modelId}): ${res.status} ${textBody.slice(0, 420)}`);
        if ([400, 403, 404, 410].includes(res.status)) {
          console.warn(lastErr.message);
          continue;
        }
        throw lastErr;
      }

      const out = extractHfGeneratedText(data);
      if (out && String(out).trim()) {
        if (modelId !== candidates[0]) {
          console.info(`Hugging Face: succeeded with fallback model "${modelId}"`);
        }
        return { text: String(out).trim(), modelId };
      }

      lastErr = new Error(`Hugging Face (${modelId}): empty or unexpected response shape`);
    } catch (e) {
      if (e.message?.includes('503') && e.message?.includes('Hugging Face model is loading')) {
        throw e;
      }
      lastErr = e;
    }
  }

  throw (
    lastErr ||
    new Error(
      'Hugging Face: no working model in the fallback list. Set HF_MODEL in .env to a model your token can run, ' +
        'or use Groq (GROQ_API_KEY). See README → Free AI providers.'
    )
  );
}

function groqJsonRetryable(msg) {
  return /json|response_format|response format|invalid/i.test(msg || '');
}

async function groqChatOnce(key, model, prompt, jsonMode) {
  const body = {
    model,
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.35,
    max_tokens: 8192,
  };
  if (jsonMode) {
    body.response_format = { type: 'json_object' };
  }

  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${key}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  const textBody = await res.text();
  let data;
  try {
    data = textBody ? JSON.parse(textBody) : {};
  } catch {
    throw new Error(`Groq: invalid response ${textBody.slice(0, 300)}`);
  }

  if (!res.ok) {
    const msg = data.error?.message || data.message || textBody.slice(0, 400);
    const err = new Error(`Groq (${model}): ${msg}`);
    err.status = res.status;
    err.groqBody = msg;
    throw err;
  }

  const content = data.choices?.[0]?.message?.content;
  if (!content || !String(content).trim()) {
    throw new Error(`Groq (${model}): empty message content`);
  }
  return String(content).trim();
}

/**
 * Groq: free tier, OpenAI-compatible. Keys: https://console.groq.com/keys
 * @returns {{ text: string, modelId: string }}
 */
async function callGroq(prompt) {
  const key = process.env.GROQ_API_KEY;
  if (!key) {
    throw new Error(
      'GROQ_API_KEY is not set. Get a free API key at https://console.groq.com/keys and add it to .env, then restart the server.'
    );
  }

  const candidates = [
    ...new Set(
      [(process.env.GROQ_MODEL || '').trim(), 'llama-3.1-8b-instant', 'llama-3.3-70b-versatile', 'llama-3.1-70b-versatile'].filter(
        Boolean
      )
    ),
  ];

  let lastErr = null;

  for (const model of candidates) {
    try {
      try {
        const text = await groqChatOnce(key, model, prompt, true);
        return { text, modelId: model };
      } catch (e1) {
        if (e1.status === 429 || isRateLimitedError(e1)) {
          throw new Error(
            'Groq rate limit reached. Wait a minute or switch to Gemini / Hugging Face in the builder.'
          );
        }
        if (e1.status === 400 && groqJsonRetryable(e1.groqBody || e1.message)) {
          const text = await groqChatOnce(key, model, prompt, false);
          return { text, modelId: model };
        }
        throw e1;
      }
    } catch (e) {
      lastErr = e;
      if (e.message?.includes('Groq rate limit')) throw e;
      if (e.status === 404 || /model.*not found|decommissioned|invalid model/i.test(e.message || '')) {
        console.warn(`Groq model "${model}" skipped:`, e.message);
        continue;
      }
      if (model === candidates[candidates.length - 1]) {
        throw e;
      }
      console.warn(`Groq model "${model}" failed, trying next…`, e.message);
    }
  }

  throw lastErr || new Error('Groq: all model candidates failed');
}

/**
 * POST /api/ai/analyze
 * Body: { resumeText?, resumeData?, jobDescription, aiProvider: 'gemini' | 'huggingface' }
 */
exports.analyze = async (req, res) => {
  try {
    const { resumeText, resumeData, jobDescription, aiProvider } = req.body;

    if (!jobDescription || !String(jobDescription).trim()) {
      return res.status(400).json({
        success: false,
        message: 'Job description is required',
      });
    }

    let resumePayload = resumeData;
    if (!resumePayload && resumeText) {
      resumePayload = { rawResumeText: String(resumeText).slice(0, 12000) };
    }
    if (!resumePayload) {
      return res.status(400).json({
        success: false,
        message: 'Provide resumeText or resumeData (structured JSON)',
      });
    }

    const provider = (aiProvider || 'gemini').toLowerCase();
    const prompt = buildPrompt(resumePayload, String(jobDescription).slice(0, 15000));

    let raw;
    let geminiModel = null;
    let hfModel = null;
    let groqModel = null;

    if (provider === 'huggingface' || provider === 'hf') {
      const h = await callHuggingFace(prompt);
      raw = h.text;
      hfModel = h.modelId;
    } else if (provider === 'groq') {
      const q = await callGroq(prompt);
      raw = q.text;
      groqModel = q.modelId;
    } else {
      const g = await callGemini(prompt);
      raw = g.text;
      geminiModel = g.modelId;
    }

    let parsed;
    try {
      parsed = extractJsonFromText(raw);
    } catch (parseErr) {
      console.error('JSON parse error:', parseErr.message, raw?.slice?.(0, 500));
      return res.status(502).json({
        success: false,
        message:
          'AI returned an invalid format. Try another provider (Groq / Gemini / Hugging Face) or shorten the resume and job description.',
        rawPreview: typeof raw === 'string' ? raw.slice(0, 800) : undefined,
      });
    }

    const atsScore = Math.min(100, Math.max(0, Number(parsed.atsScore) || 0));
    const missingKeywords = Array.isArray(parsed.missingKeywords)
      ? parsed.missingKeywords.map(String).slice(0, 15)
      : [];
    const suggestions = Array.isArray(parsed.suggestions)
      ? parsed.suggestions.map(String).slice(0, 15)
      : [];
    const optimizedResume =
      typeof parsed.optimizedResume === 'string'
        ? parsed.optimizedResume
        : String(parsed.optimizedResume || '');

    const providerUsed =
      provider === 'huggingface' || provider === 'hf'
        ? 'huggingface'
        : provider === 'groq'
          ? 'groq'
          : 'gemini';

    return res.json({
      success: true,
      atsScore,
      missingKeywords,
      suggestions,
      optimizedResume,
      providerUsed,
      geminiModel: geminiModel || undefined,
      hfModel: hfModel || undefined,
      groqModel: groqModel || undefined,
    });
  } catch (err) {
    console.error('analyze error:', err);
    const status = isRateLimitedError(err) ? 429 : 500;
    return res.status(status).json({
      success: false,
      message: err.message || 'AI analysis failed',
    });
  }
};

/**
 * POST /api/ai/parse-file — extract text from uploaded .txt or .pdf (multipart field: file)
 */
exports.parseFile = async (req, res) => {
  try {
    if (!req.file || !req.file.buffer) {
      return res.status(400).json({ success: false, message: 'No file uploaded (field name: file)' });
    }
    const name = (req.file.originalname || '').toLowerCase();
    let text = '';

    if (name.endsWith('.pdf') || req.file.mimetype === 'application/pdf') {
      const parsed = await pdfParse(req.file.buffer);
      text = parsed.text || '';
    } else {
      text = req.file.buffer.toString('utf8');
    }

    text = text.replace(/\0/g, '').trim();
    if (!text) {
      return res.status(400).json({
        success: false,
        message: 'Could not extract text from file. Try a .txt file or paste your resume.',
      });
    }

    return res.json({ success: true, text: text.slice(0, 50000) });
  } catch (err) {
    console.error('parseFile error:', err);
    return res.status(500).json({
      success: false,
      message: 'Failed to read uploaded file',
    });
  }
};
