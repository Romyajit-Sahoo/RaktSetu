const express = require('express');
const hospitalController = require('../controllers/hospital.controller');
const validate = require('../middleware/validate.middleware');
const {
  hospitalSearchQuerySchema,
  hospitalIdParamsSchema,
} = require('../validators/hospital.validator');

const router = express.Router();

router.get('/search', validate({ query: hospitalSearchQuerySchema }), hospitalController.search);
router.get('/:id', validate({ params: hospitalIdParamsSchema }), hospitalController.getById);

module.exports = router;
