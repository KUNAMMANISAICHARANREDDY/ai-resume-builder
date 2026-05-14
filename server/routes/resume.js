const express = require('express');
const router = express.Router();
const authMiddleware = require('../middleware/authMiddleware');
const resumeController = require('../controllers/resumeController');

router.use(authMiddleware);

router.post('/', resumeController.createResume);
router.get('/', resumeController.listResumes);
router.get('/:id', resumeController.getResume);
router.put('/:id', resumeController.updateResume);
router.delete('/:id', resumeController.deleteResume);

module.exports = router;
