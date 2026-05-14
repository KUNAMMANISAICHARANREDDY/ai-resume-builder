/**
 * Results page: ATS score UI, keywords, suggestions, export, save.
 * Uses ES modules for docx generation.
 */
import { Document, Packer, Paragraph, TextRun } from 'https://esm.sh/docx@8.5.0';

function getToken() {
  return localStorage.getItem('token');
}

function authHeaders() {
  const t = getToken();
  return {
    'Content-Type': 'application/json',
    Authorization: t ? `Bearer ${t}` : '',
  };
}

function setLoading(on) {
  const el = document.getElementById('loading');
  if (!el) return;
  el.classList.toggle('show', !!on);
}

function showMsg(text, type) {
  const el = document.getElementById('result-msg');
  if (!el) return;
  el.textContent = text || '';
  el.className = 'msg show ' + (type || '');
  if (!text) el.classList.remove('show');
}

function readPayload() {
  try {
    const raw = sessionStorage.getItem('lastResult');
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

function applyScoreUI(score) {
  const s = Math.min(100, Math.max(0, Number(score) || 0));
  const circle = document.getElementById('score-circle');
  const val = document.getElementById('score-value');
  const label = document.getElementById('score-label');
  val.textContent = String(s);
  circle.style.setProperty('--score', String(s));

  let color = 'var(--error)';
  let text = 'Poor';
  if (s >= 71) {
    color = 'var(--success)';
    text = 'Excellent';
  } else if (s >= 41) {
    color = 'var(--warning)';
    text = 'Average';
  }
  circle.style.setProperty('--color', color);
  label.textContent = text;
}

function renderKeywords(list) {
  const wrap = document.getElementById('kw-tags');
  wrap.innerHTML = '';
  if (!list || !list.length) {
    wrap.innerHTML = '<span style="color:var(--text-muted)">No keywords returned.</span>';
    return;
  }
  list.forEach((kw) => {
    const span = document.createElement('span');
    span.className = 'tag';
    span.textContent = kw;
    wrap.appendChild(span);
  });
}

function renderSuggestions(list) {
  const el = document.getElementById('suggestions');
  el.innerHTML = '';
  if (!list || !list.length) {
    el.innerHTML = '<p style="color:var(--text-muted)">No suggestions returned.</p>';
    return;
  }
  const ol = document.createElement('ol');
  list.forEach((item, i) => {
    const li = document.createElement('li');
    li.textContent = item;
    ol.appendChild(li);
  });
  el.appendChild(ol);
}

function waitForJsPDF() {
  return new Promise((resolve, reject) => {
    if (window.jspdf?.jsPDF) return resolve(window.jspdf.jsPDF);
    const t0 = Date.now();
    const id = setInterval(() => {
      if (window.jspdf?.jsPDF) {
        clearInterval(id);
        resolve(window.jspdf.jsPDF);
      } else if (Date.now() - t0 > 8000) {
        clearInterval(id);
        reject(new Error('jsPDF failed to load'));
      }
    }, 50);
  });
}

async function downloadPdf(text) {
  const JsPDF = await waitForJsPDF();
  const doc = new JsPDF({ unit: 'mm', format: 'a4' });
  const margin = 15;
  const maxW = 180;
  const lines = doc.splitTextToSize(text || ' ', maxW);
  doc.setFont('times', 'normal');
  doc.text(lines, margin, margin);
  doc.save('ats-resume.pdf');
}

/** One block to paste into Claude (or any chat AI) to refine the ATS draft. */
function buildClaudePrompt(payload) {
  const jd = payload.jobDescription || '(no job description pasted)';
  const kw = (payload.missingKeywords || []).join(', ') || '(none listed)';
  const sug = (payload.suggestions || []).map((s, i) => `${i + 1}. ${s}`).join('\n') || '(none listed)';
  const draft = payload.optimizedResume || '(no optimized text yet)';
  const score = payload.atsScore ?? '—';

  return `You are an expert resume editor. I already ran an ATS-style pass on my resume. Your job: polish the final resume text for clarity, grammar, and impact. Keep facts truthful; do not invent employers, dates, or degrees.

Context:
- Approximate ATS-style score (0–100): ${score}
- Missing or weak keywords vs the job description: ${kw}
- Improvement suggestions I received:
${sug}

Job description I am targeting:
---
${jd}
---

Current ATS-optimized draft (edit this into my final resume):
---
${draft}
---

Please:
1) Return a single clean resume in plain text I can paste into Word/Google Docs.
2) Use clear section headings (e.g. SUMMARY, EXPERIENCE, EDUCATION, SKILLS, PROJECTS).
3) Keep length reasonable for one page if possible.
4) Briefly list 3–5 edits you made at the end under a line "--- Notes ---".`;
}

async function downloadDocx(text) {
  const paragraphs = (text || ' ')
    .split('\n')
    .map((line) => new Paragraph({ children: [new TextRun({ text: line || ' ' })] }));
  const doc = new Document({
    sections: [{ children: paragraphs }],
  });
  const blob = await Packer.toBlob(doc);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'ats-resume.docx';
  a.click();
  URL.revokeObjectURL(a.href);
}

window.addEventListener('DOMContentLoaded', () => {
  if (!getToken()) {
    window.location.href = 'index.html';
    return;
  }

  const payload = readPayload();
  if (!payload) {
    showMsg('No analysis data found. Go to the builder and run “Analyze”.', 'error');
    return;
  }

  applyScoreUI(payload.atsScore);
  const meta = document.getElementById('model-meta');
  if (meta) {
    const bits = [];
    if (payload.providerUsed) bits.push(`Provider: ${payload.providerUsed}`);
    if (payload.groqModel) bits.push(`Groq: ${payload.groqModel}`);
    if (payload.geminiModel) bits.push(`Gemini: ${payload.geminiModel}`);
    if (payload.hfModel) bits.push(`HF model: ${payload.hfModel}`);
    meta.textContent = bits.join(' · ');
  }
  renderKeywords(payload.missingKeywords);
  renderSuggestions(payload.suggestions);
  document.getElementById('resume-preview').textContent = payload.optimizedResume || '';

  document.getElementById('btn-copy')?.addEventListener('click', async () => {
    const t = payload.optimizedResume || '';
    try {
      await navigator.clipboard.writeText(t);
      showMsg('Resume text copied. Paste into any editor or AI.', 'success');
      setTimeout(() => showMsg('', ''), 2500);
    } catch {
      showMsg('Clipboard not available in this browser.', 'error');
    }
  });

  document.getElementById('btn-copy-claude')?.addEventListener('click', async () => {
    const t = buildClaudePrompt(payload);
    try {
      await navigator.clipboard.writeText(t);
      showMsg('Claude prompt copied. Open claude.ai → new chat → paste → Send.', 'success');
      setTimeout(() => showMsg('', ''), 3500);
    } catch {
      showMsg('Clipboard not available in this browser.', 'error');
    }
  });

  document.getElementById('btn-pdf')?.addEventListener('click', async () => {
    try {
      setLoading(true);
      await downloadPdf(payload.optimizedResume || '');
    } catch (e) {
      console.error(e);
      showMsg(e.message || 'PDF export failed.', 'error');
    } finally {
      setLoading(false);
    }
  });

  document.getElementById('btn-docx')?.addEventListener('click', async () => {
    try {
      setLoading(true);
      await downloadDocx(payload.optimizedResume || '');
    } catch (e) {
      console.error(e);
      showMsg('DOCX export failed.', 'error');
    } finally {
      setLoading(false);
    }
  });

  document.getElementById('btn-save-account')?.addEventListener('click', async () => {
    try {
      setLoading(true);
      const body = {
        title: payload.title || 'ATS Resume',
        originalResume: payload.originalResumeText || '',
        jobDescription: payload.jobDescription || '',
        atsResume: payload.optimizedResume || '',
        atsScore: payload.atsScore ?? 0,
        suggestions: payload.suggestions || [],
        missingKeywords: payload.missingKeywords || [],
        structuredResume: payload.structuredResume || null,
      };
      const res = await fetch('/api/resume', {
        method: 'POST',
        headers: authHeaders(),
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        showMsg(data.message || 'Save failed.', 'error');
        return;
      }
      showMsg('Saved to your account. Open the dashboard to see it.', 'success');
    } catch (e) {
      console.error(e);
      showMsg('Network error while saving.', 'error');
    } finally {
      setLoading(false);
    }
  });
});
