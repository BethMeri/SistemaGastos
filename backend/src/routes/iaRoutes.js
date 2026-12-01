const express = require('express');
const router = express.Router();
const { predecirCategoria } = require('../controllers/iaController');

router.post('/clasificar', predecirCategoria);

module.exports = router;