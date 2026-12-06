"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const authMiddleware_1 = require("../middleware/authMiddleware");
const adminController_1 = require("../controllers/adminController");
const paymentProofController_1 = require("../controllers/paymentProofController");
const analyticsController_1 = require("../controllers/analyticsController");
const router = (0, express_1.Router)();
// Protect all admin management routes with verifyAdminToken
router.use(authMiddleware_1.verifyAdminToken);
// 1. Dashboard Analytics & Statistics
router.get('/stats', adminController_1.getDashboardStats);
router.get('/analytics', analyticsController_1.getAdminAnalytics);
// 2. Orders Management
router.get('/orders', adminController_1.getAdminOrders);
router.get('/orders/:id', adminController_1.getAdminOrderById);
router.get('/orders/:id/history', adminController_1.getAdminOrderHistory);
router.put('/orders/:id/status', adminController_1.updateOrderStatus);
router.get('/orders/:orderId/payment-proofs', paymentProofController_1.getAdminOrderProofs);
router.get('/payment-proofs/:proofId/file', paymentProofController_1.getAdminProofFile);
router.put('/payment-proofs/:proofId/approve', paymentProofController_1.approvePaymentProof);
router.put('/payment-proofs/:proofId/reject', paymentProofController_1.rejectPaymentProof);
// 3. Products Management (Admin Catalog)
router.get('/products', adminController_1.getAdminProducts);
// 4. Customer Reviews Moderation
router.get('/reviews', adminController_1.getAdminReviews);
router.put('/reviews/:id/approve', adminController_1.updateReviewApproval);
router.delete('/reviews/:id', adminController_1.deleteReview);
// 5. VIP Newsletter Subscribers
router.get('/subscribers', adminController_1.getAdminSubscribers);
// 6. Admin Account & Security
router.get('/profile', adminController_1.getAdminProfile);
router.post('/change-password', adminController_1.changeAdminPassword);
exports.default = router;
