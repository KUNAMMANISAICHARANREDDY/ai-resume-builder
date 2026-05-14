const Resume = require('../models/Resume');

/**
 * Build plain text from structured resume object (for storage / AI)
 */
function structuredToText(data) {
  if (!data || typeof data !== 'object') return '';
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

exports.structuredToText = structuredToText;

/**
 * POST /api/resume — save resume for logged-in user
 */
exports.createResume = async (req, res) => {
  try {
    const {
      title,
      originalResume,
      jobDescription,
      atsResume,
      atsScore,
      suggestions,
      missingKeywords,
      structuredResume,
    } = req.body;

    let text = originalResume || '';
    if (structuredResume && typeof structuredResume === 'object') {
      text = text || structuredToText(structuredResume);
    }

    const doc = await Resume.create({
      userId: req.user._id,
      title: (title && String(title).trim()) || 'Untitled Resume',
      originalResume: text,
      structuredResume: structuredResume || null,
      jobDescription: jobDescription || '',
      atsResume: atsResume || '',
      atsScore: typeof atsScore === 'number' ? atsScore : Number(atsScore) || 0,
      suggestions: Array.isArray(suggestions) ? suggestions : [],
      missingKeywords: Array.isArray(missingKeywords) ? missingKeywords : [],
    });

    return res.status(201).json({ success: true, resume: doc });
  } catch (err) {
    console.error('createResume error:', err);
    return res.status(500).json({ success: false, message: 'Could not save resume' });
  }
};

/**
 * GET /api/resume — list user's resumes
 */
exports.listResumes = async (req, res) => {
  try {
    const list = await Resume.find({ userId: req.user._id })
      .sort({ createdAt: -1 })
      .select('title atsScore createdAt jobDescription');
    return res.json({ success: true, resumes: list });
  } catch (err) {
    console.error('listResumes error:', err);
    return res.status(500).json({ success: false, message: 'Could not load resumes' });
  }
};

/**
 * GET /api/resume/:id
 */
exports.getResume = async (req, res) => {
  try {
    const resume = await Resume.findOne({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (!resume) {
      return res.status(404).json({ success: false, message: 'Resume not found' });
    }
    return res.json({ success: true, resume });
  } catch (err) {
    console.error('getResume error:', err);
    return res.status(500).json({ success: false, message: 'Could not load resume' });
  }
};

/**
 * PUT /api/resume/:id
 */
exports.updateResume = async (req, res) => {
  try {
    const allowed = [
      'title',
      'originalResume',
      'jobDescription',
      'atsResume',
      'atsScore',
      'suggestions',
      'missingKeywords',
      'structuredResume',
    ];
    const updates = {};
    allowed.forEach((k) => {
      if (req.body[k] !== undefined) updates[k] = req.body[k];
    });

    const resume = await Resume.findOneAndUpdate(
      { _id: req.params.id, userId: req.user._id },
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!resume) {
      return res.status(404).json({ success: false, message: 'Resume not found' });
    }
    return res.json({ success: true, resume });
  } catch (err) {
    console.error('updateResume error:', err);
    return res.status(500).json({ success: false, message: 'Could not update resume' });
  }
};

/**
 * DELETE /api/resume/:id
 */
exports.deleteResume = async (req, res) => {
  try {
    const result = await Resume.deleteOne({
      _id: req.params.id,
      userId: req.user._id,
    });
    if (result.deletedCount === 0) {
      return res.status(404).json({ success: false, message: 'Resume not found' });
    }
    return res.json({ success: true, message: 'Resume deleted' });
  } catch (err) {
    console.error('deleteResume error:', err);
    return res.status(500).json({ success: false, message: 'Could not delete resume' });
  }
};
