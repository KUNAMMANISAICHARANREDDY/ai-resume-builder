/**
 * AI analyze: calls protected /api/ai/analyze, stores payload for result.html
 */

document.addEventListener('DOMContentLoaded', () => {
  const btn = document.getElementById('btn-analyze');
  if (!btn) return;

  btn.addEventListener('click', async () => {
    const B = window.AppBuilder;
    if (!B || !B.getToken()) {
      window.location.href = 'index.html';
      return;
    }

    const jd = B.getJobDescription();
    if (!jd) {
      B.showBuilderMsg('Please paste the job description.', 'error');
      return;
    }

    const mode = B.getActiveMode();
    let body = { jobDescription: jd, aiProvider: B.getAiProvider() };

    if (mode === 'analyze') {
      const text = B.getPastedResume();
      if (!text) {
        B.showBuilderMsg('Upload a file or paste your resume text.', 'error');
        return;
      }
      body.resumeText = text;
    } else {
      const structured = B.collectStructuredResume();
      const plain = B.structuredToPlainText(structured);
      if (!plain) {
        B.showBuilderMsg('Fill at least some fields in your new resume.', 'error');
        return;
      }
      body.resumeData = structured;
    }

    try {
      B.setLoading(true);
      btn.disabled = true;

      const res = await fetch('/api/ai/analyze', {
        method: 'POST',
        headers: B.authHeaders(),
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        window.location.href = 'index.html';
        return;
      }
      if (!res.ok || !data.success) {
        let msg = data.message || 'AI analysis failed.';
        if (res.status === 429) {
          msg += ' Try Groq (add GROQ_API_KEY), another provider, or wait a minute.';
        }
        if (res.status === 502 && data.rawPreview) {
          console.warn('AI raw preview (truncated):', data.rawPreview);
        }
        B.showBuilderMsg(msg, 'error');
        return;
      }

      const structured = mode === 'create' ? B.collectStructuredResume() : null;
      const originalText =
        mode === 'analyze'
          ? B.getPastedResume()
          : B.structuredToPlainText(structured);

      const titleGuess =
        (structured?.personal?.name && `${structured.personal.name} — ATS`) ||
        (originalText && originalText.split('\n')[0]?.slice(0, 60)) ||
        'ATS optimized resume';

      sessionStorage.setItem(
        'lastResult',
        JSON.stringify({
          atsScore: data.atsScore,
          missingKeywords: data.missingKeywords || [],
          suggestions: data.suggestions || [],
          optimizedResume: data.optimizedResume || '',
          jobDescription: jd,
          title: titleGuess,
          structuredResume: structured,
          originalResumeText: originalText,
          providerUsed: data.providerUsed,
          geminiModel: data.geminiModel,
          hfModel: data.hfModel,
          groqModel: data.groqModel,
        })
      );

      window.location.href = 'result.html';
    } catch (e) {
      console.error(e);
      B.showBuilderMsg('Network error calling AI.', 'error');
    } finally {
      btn.disabled = false;
      B.setLoading(false);
    }
  });
});
