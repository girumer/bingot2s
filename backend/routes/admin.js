const express = require('express');
const router = express.Router();
const { adminLogin, getAllUsers,broadcastToAllCustomers,getTransactions,registerUser, deleteUser, createPromo, listPromos, togglePromo } = require('../controllers/adminController');
const { verifyAdmin } = require('../middleware/adminMiddleware'); // optional middleware

// Admin login
router.post('/login', adminLogin);
router.get('/login', (req, res) => {
  res.send('Admin login endpoint works. Use POST to login.');
});
router.post('/register-user', verifyAdmin, registerUser);
router.post('/brodcast',verifyAdmin,broadcastToAllCustomers);
router.delete('/delete-user/:userId', verifyAdmin, deleteUser);
// Protected admin routes
router.get('/users', verifyAdmin, getAllUsers);
router.get('/transactions', verifyAdmin, getTransactions);
// Promo codes
router.post('/promo/create', verifyAdmin, createPromo);
router.get('/promo/list', verifyAdmin, listPromos);
router.post('/promo/toggle', verifyAdmin, togglePromo);

module.exports = router;
