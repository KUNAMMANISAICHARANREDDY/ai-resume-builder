/**
 * Resume builder: dynamic sections, modes, preview, save without AI.
 * Exposes window.AppBuilder for ai.js
 */

function setLoading(on) {
  const el = document.getElementById('loading');
  if (!el) return;
  el.classList.toggle('show', !!on);
}

function showBuilderMsg(text, type) {
  const el = document.getElementById('builder-msg');
  if (!el) return;
  el.textContent = text || '';
  el.className = 'msg show ' + (type || '');
  if (!text) el.classList.remove('show');
}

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

function tplExp(i) {
  return `
    <div class="repeat-block" data-exp="${i}">
      <div class="form-group"><label>Job title</label><input type="text" class="ex-title" /></div>
      <div class="form-group"><label>Company</label><input type="text" class="ex-company" /></div>
      <div class="form-group"><label>Duration</label><input type="text" class="ex-duration" placeholder="Jan 2022 – Present" /></div>
      <div class="form-group"><label>Description</label><textarea class="ex-desc"></textarea></div>
    </div>`;
}

function tplEdu(i) {
  return `
    <div class="repeat-block" data-edu="${i}">
      <div class="form-group"><label>Degree</label><input type="text" class="ed-degree" /></div>
      <div class="form-group"><label>College</label><input type="text" class="ed-college" /></div>
      <div class="form-group"><label>Year</label><input type="text" class="ed-year" /></div>
      <div class="form-group"><label>CGPA</label><input type="text" class="ed-cgpa" /></div>
    </div>`;
}

function tplProj(i) {
  return `
    <div class="repeat-block" data-proj="${i}">
      <div class="form-group"><label>Title</label><input type="text" class="pr-title" /></div>
      <div class="form-group"><label>Description</label><textarea class="pr-desc"></textarea></div>
      <div class="form-group"><label>Tech used</label><input type="text" class="pr-tech" /></div>
    </div>`;
}

function tplCert(i) {
  return `
    <div class="repeat-block" data-cert="${i}">
      <div class="form-group"><label>Name</label><input type="text" class="ce-name" /></div>
      <div class="form-group"><label>Issuer</label><input type="text" class="ce-issuer" /></div>
      <div class="form-group"><label>Year</label><input type="text" class="ce-year" /></div>
    </div>`;
}

function collectStructuredResume() {
  const skillsRaw = document.getElementById('skills-input')?.value || '';
  const skills = skillsRaw
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const experience = [];
  document.querySelectorAll('#exp-container .repeat-block').forEach((block) => {
    experience.push({
      title: block.querySelector('.ex-title')?.value?.trim() || '',
      company: block.querySelector('.ex-company')?.value?.trim() || '',
      duration: block.querySelector('.ex-duration')?.value?.trim() || '',
      description: block.querySelector('.ex-desc')?.value?.trim() || '',
    });
  });

  const education = [];
  document.querySelectorAll('#edu-container .repeat-block').forEach((block) => {
    education.push({
      degree: block.querySelector('.ed-degree')?.value?.trim() || '',
      college: block.querySelector('.ed-college')?.value?.trim() || '',
      year: block.querySelector('.ed-year')?.value?.trim() || '',
      cgpa: block.querySelector('.ed-cgpa')?.value?.trim() || '',
    });
  });

  const projects = [];
  document.querySelectorAll('#proj-container .repeat-block').forEach((block) => {
    projects.push({
      title: block.querySelector('.pr-title')?.value?.trim() || '',
      description: block.querySelector('.pr-desc')?.value?.trim() || '',
      tech: block.querySelector('.pr-tech')?.value?.trim() || '',
    });
  });

  const certifications = [];
  document.querySelectorAll('#cert-container .repeat-block').forEach((block) => {
    certifications.push({
      name: block.querySelector('.ce-name')?.value?.trim() || '',
      issuer: block.querySelector('.ce-issuer')?.value?.trim() || '',
      year: block.querySelector('.ce-year')?.value?.trim() || '',
    });
  });

  return {
    personal: {
      name: document.getElementById('pi-name')?.value?.trim() || '',
      email: document.getElementById('pi-email')?.value?.trim() || '',
      phone: document.getElementById('pi-phone')?.value?.trim() || '',
      linkedin: document.getElementById('pi-linkedin')?.value?.trim() || '',
      portfolio: document.getElementById('pi-portfolio')?.value?.trim() || '',
    },
    experience,
    education,
    skills,
    projects,
    certifications,
  };
}

function structuredToPlainText(data) {
  if (!data) return '';
  const lines = [];
  const p = data.personal || {};
  lines.push(`${p.name || ''}`.trim());
  if (p.email) lines.push(`Email: ${p.email}`);
  if (p.phone) lines.push(`Phone: ${p.phone}`);
  if (p.linkedin) lines.push(`LinkedIn: ${p.linkedin}`);
  if (p.portfolio) lines.push(`Portfolio: ${p.portfolio}`);
  lines.push('');
  lines.push('WORK EXPERIENCE');
  (data.experience || []).forEach((e) => {
    lines.push(`${e.title || ''} at ${e.company || ''} (${e.duration || ''})`);
    if (e.description) lines.push(e.description);
    lines.push('');
  });
  lines.push('EDUCATION');
  (data.education || []).forEach((ed) => {
    lines.push(`${ed.degree || ''} — ${ed.college || ''} (${ed.year || ''}) CGPA: ${ed.cgpa || ''}`);
  });
  lines.push('');
  lines.push(`SKILLS: ${(data.skills || []).join(', ')}`);
  lines.push('');
  lines.push('PROJECTS');
  (data.projects || []).forEach((pr) => {
    lines.push(`${pr.title || ''}: ${pr.description || ''} Tech: ${pr.tech || ''}`);
  });
  lines.push('');
  lines.push('CERTIFICATIONS');
  (data.certifications || []).forEach((c) => {
    lines.push(`${c.name || ''} — ${c.issuer || ''} (${c.year || ''})`);
  });
  return lines.join('\n').trim();
}

function getActiveMode() {
  return document.querySelector('.mode-btn.active')?.getAttribute('data-mode') || 'analyze';
}

function getJobDescription() {
  if (getActiveMode() === 'analyze') {
    return document.getElementById('jd-analyze')?.value?.trim() || '';
  }
  return document.getElementById('jd-create')?.value?.trim() || '';
}

/** Cached text from last successful file parse */
let lastUploadedText = '';

async function handleFileUpload(file) {
  if (!file) return;
  if (!getToken()) {
    showBuilderMsg('Please login first.', 'error');
    return;
  }
  try {
    setLoading(true);
    const fd = new FormData();
    fd.append('file', file);
    const res = await fetch('/api/ai/parse-file', {
      method: 'POST',
      headers: { Authorization: `Bearer ${getToken()}` },
      body: fd,
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.success) {
      showBuilderMsg(data.message || 'Could not read file.', 'error');
      return;
    }
    lastUploadedText = data.text || '';
    const paste = document.getElementById('pasted-resume');
    if (paste) paste.value = lastUploadedText;
    showBuilderMsg('Resume text extracted from file.', 'success');
  } catch (e) {
    console.error(e);
    showBuilderMsg('Upload failed. Try .txt or paste your resume.', 'error');
  } finally {
    setLoading(false);
  }
}

function fillFormFromStructured(data) {
  if (!data) return;
  const p = data.personal || {};
  document.getElementById('pi-name').value = p.name || '';
  document.getElementById('pi-email').value = p.email || '';
  document.getElementById('pi-phone').value = p.phone || '';
  document.getElementById('pi-linkedin').value = p.linkedin || '';
  document.getElementById('pi-portfolio').value = p.portfolio || '';
  document.getElementById('skills-input').value = (data.skills || []).join(', ');

  const exList = data.experience && data.experience.length ? data.experience : [{}];
  document.getElementById('exp-container').innerHTML = '';
  exList.forEach((_, idx) => {
    document.getElementById('exp-container').insertAdjacentHTML('beforeend', tplExp(idx));
  });
  exList.forEach((ex, idx) => {
    const block = document.querySelector(`#exp-container .repeat-block:nth-child(${idx + 1})`);
    if (!block) return;
    block.querySelector('.ex-title').value = ex.title || '';
    block.querySelector('.ex-company').value = ex.company || '';
    block.querySelector('.ex-duration').value = ex.duration || '';
    block.querySelector('.ex-desc').value = ex.description || '';
  });

  const eduList = data.education && data.education.length ? data.education : [{}];
  document.getElementById('edu-container').innerHTML = '';
  eduList.forEach((_, idx) => {
    document.getElementById('edu-container').insertAdjacentHTML('beforeend', tplEdu(idx));
  });
  eduList.forEach((ed, idx) => {
    const block = document.querySelector(`#edu-container .repeat-block:nth-child(${idx + 1})`);
    if (!block) return;
    block.querySelector('.ed-degree').value = ed.degree || '';
    block.querySelector('.ed-college').value = ed.college || '';
    block.querySelector('.ed-year').value = ed.year || '';
    block.querySelector('.ed-cgpa').value = ed.cgpa || '';
  });

  const prList = data.projects && data.projects.length ? data.projects : [{}];
  document.getElementById('proj-container').innerHTML = '';
  prList.forEach((_, idx) => {
    document.getElementById('proj-container').insertAdjacentHTML('beforeend', tplProj(idx));
  });
  prList.forEach((pr, idx) => {
    const block = document.querySelector(`#proj-container .repeat-block:nth-child(${idx + 1})`);
    if (!block) return;
    block.querySelector('.pr-title').value = pr.title || '';
    block.querySelector('.pr-desc').value = pr.description || '';
    block.querySelector('.pr-tech').value = pr.tech || '';
  });

  const ceList = data.certifications && data.certifications.length ? data.certifications : [{}];
  document.getElementById('cert-container').innerHTML = '';
  ceList.forEach((_, idx) => {
    document.getElementById('cert-container').insertAdjacentHTML('beforeend', tplCert(idx));
  });
  ceList.forEach((c, idx) => {
    const block = document.querySelector(`#cert-container .repeat-block:nth-child(${idx + 1})`);
    if (!block) return;
    block.querySelector('.ce-name').value = c.name || '';
    block.querySelector('.ce-issuer').value = c.issuer || '';
    block.querySelector('.ce-year').value = c.year || '';
  });
}

async function loadResumeForEdit(id) {
  try {
    setLoading(true);
    const res = await fetch(`/api/resume/${id}`, { headers: authHeaders() });
    const data = await res.json();
    if (!res.ok || !data.success) {
      showBuilderMsg(data.message || 'Could not load resume for editing.', 'error');
      return;
    }
    const r = data.resume;
    if (r.structuredResume) {
      document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b.getAttribute('data-mode') === 'create'));
      document.getElementById('mode-analyze').classList.remove('active');
      document.getElementById('mode-create').classList.add('active');
      fillFormFromStructured(r.structuredResume);
    } else {
      document.getElementById('pasted-resume').value = r.originalResume || '';
    }
    if (r.jobDescription) {
      document.getElementById('jd-analyze').value = r.jobDescription;
      document.getElementById('jd-create').value = r.jobDescription;
    }
    window.__editingResumeId = id;
    showBuilderMsg('Loaded resume for editing. Save again from the results page or use Save resume.', 'success');
  } catch (e) {
    console.error(e);
    showBuilderMsg('Network error loading resume.', 'error');
  } finally {
    setLoading(false);
    sessionStorage.removeItem('editResumeId');
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (!getToken()) {
    window.location.href = 'index.html';
    return;
  }

  document.getElementById('exp-container').innerHTML = tplExp(0);
  document.getElementById('edu-container').innerHTML = tplEdu(0);
  document.getElementById('proj-container').innerHTML = tplProj(0);
  document.getElementById('cert-container').innerHTML = tplCert(0);

  let expI = 1;
  document.getElementById('add-exp')?.addEventListener('click', () => {
    document.getElementById('exp-container').insertAdjacentHTML('beforeend', tplExp(expI++));
  });
  let eduI = 1;
  document.getElementById('add-edu')?.addEventListener('click', () => {
    document.getElementById('edu-container').insertAdjacentHTML('beforeend', tplEdu(eduI++));
  });
  let projI = 1;
  document.getElementById('add-proj')?.addEventListener('click', () => {
    document.getElementById('proj-container').insertAdjacentHTML('beforeend', tplProj(projI++));
  });
  let certI = 1;
  document.getElementById('add-cert')?.addEventListener('click', () => {
    document.getElementById('cert-container').insertAdjacentHTML('beforeend', tplCert(certI++));
  });

  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-mode');
      document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b === btn));
      document.getElementById('mode-analyze').classList.toggle('active', mode === 'analyze');
      document.getElementById('mode-create').classList.toggle('active', mode === 'create');
      showBuilderMsg('', '');
    });
  });

  document.getElementById('upload-resume')?.addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) handleFileUpload(f);
  });

  document.getElementById('btn-preview')?.addEventListener('click', () => {
    const mode = getActiveMode();
    let text = '';
    if (mode === 'analyze') {
      text = document.getElementById('pasted-resume')?.value?.trim() || lastUploadedText;
    } else {
      text = structuredToPlainText(collectStructuredResume());
    }
    if (!text) {
      showBuilderMsg('Nothing to preview yet.', 'error');
      return;
    }
    const w = window.open('', '_blank');
    if (w) {
      w.document.write(`<pre style="font-family:Times New Roman,serif;padding:1rem;">${text.replace(/</g, '&lt;')}</pre>`);
      w.document.close();
    }
  });

  document.getElementById('btn-save')?.addEventListener('click', async () => {
    if (!getToken()) {
      window.location.href = 'index.html';
      return;
    }
    const mode = getActiveMode();
    let original = '';
    let structured = null;
    if (mode === 'analyze') {
      original = document.getElementById('pasted-resume')?.value?.trim() || lastUploadedText;
    } else {
      structured = collectStructuredResume();
      original = structuredToPlainText(structured);
    }
    if (!original) {
      showBuilderMsg('Add resume text or fill the form before saving.', 'error');
      return;
    }
    const title =
      (structured?.personal?.name || original.split('\n')[0] || 'My resume').slice(0, 80) || 'My resume';
    try {
      setLoading(true);
      const body = {
        title,
        originalResume: original,
        jobDescription: getJobDescription(),
        structuredResume: structured,
      };
      const url = window.__editingResumeId ? `/api/resume/${window.__editingResumeId}` : '/api/resume';
      const method = window.__editingResumeId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: authHeaders(),
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        showBuilderMsg(data.message || 'Save failed.', 'error');
        return;
      }
      if (!window.__editingResumeId && data.resume?._id) {
        window.__editingResumeId = data.resume._id;
      }
      showBuilderMsg('Resume saved to your account.', 'success');
    } catch (e) {
      console.error(e);
      showBuilderMsg('Network error while saving.', 'error');
    } finally {
      setLoading(false);
    }
  });

  const editId = sessionStorage.getItem('editResumeId');
  if (editId) {
    loadResumeForEdit(editId);
  }
});

window.AppBuilder = {
  getActiveMode,
  getJobDescription,
  collectStructuredResume,
  structuredToPlainText,
  getPastedResume: () => document.getElementById('pasted-resume')?.value?.trim() || lastUploadedText,
  getAiProvider: () => document.getElementById('ai-provider')?.value || 'gemini',
  getToken,
  authHeaders,
  setLoading,
  showBuilderMsg,
};
