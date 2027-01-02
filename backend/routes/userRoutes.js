const express = require('express');
const { getUserHistory } = require('../controllers/userController');

const router = express.Router();

const verifyToken = require('../middleware/verifyToken');

// Logged-in players can only read their OWN history.
router.post('/getHistory', verifyToken, getUserHistory);

module.exports = router;
