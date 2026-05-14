const express = require('express');
const multer = require('multer');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const aiController = require('../controllers/aiController');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

/** Multer passes errors to callback — return JSON instead of HTML error page */
function uploadSingleResume(req, res, next) {
  upload.single('file')(req, res, (err) => {
    if (!err) return next();
    if (err instanceof multer.MulterError && err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({ success: false, message: 'File too large (max 5 MB).' });
    }
    return res.status(400).json({
      success: false,
      message: err.message || 'Upload failed',
    });
  });
}

/** AI analyze requires auth so usage is tied to accounts */
router.post('/analyze', authMiddleware, aiController.analyze);

/** Optional: parse resume file without saving */
router.post('/parse-file', authMiddleware, uploadSingleResume, aiController.parseFile);

module.exports = router;
