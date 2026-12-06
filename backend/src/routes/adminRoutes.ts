import { Router } from 'express';
import { verifyAdminToken } from '../middleware/authMiddleware';
import {
  getDashboardStats,
  getAdminOrders,
  getAdminOrderById,
  getAdminOrderHistory,
  updateOrderStatus,
  getAdminProducts,
  getAdminReviews,
  updateReviewApproval,
  deleteReview,
  getAdminSubscribers,
  getAdminProfile,
  changeAdminPassword
} from '../controllers/adminController';
import {
  getAdminOrderProofs,
  getAdminProofFile,
  approvePaymentProof,
  rejectPaymentProof
} from '../controllers/paymentProofController';
import { getAdminAnalytics } from '../controllers/analyticsController';

const router = Router();

// Protect all admin management routes with verifyAdminToken
router.use(verifyAdminToken);

// 1. Dashboard Analytics & Statistics
router.get('/stats', getDashboardStats);
router.get('/analytics', getAdminAnalytics);

// 2. Orders Management
router.get('/orders', getAdminOrders);
router.get('/orders/:id', getAdminOrderById);
router.get('/orders/:id/history', getAdminOrderHistory);
router.put('/orders/:id/status', updateOrderStatus);
router.get('/orders/:orderId/payment-proofs', getAdminOrderProofs);
router.get('/payment-proofs/:proofId/file', getAdminProofFile);
router.put('/payment-proofs/:proofId/approve', approvePaymentProof);
router.put('/payment-proofs/:proofId/reject', rejectPaymentProof);

// 3. Products Management (Admin Catalog)
router.get('/products', getAdminProducts);

// 4. Customer Reviews Moderation
router.get('/reviews', getAdminReviews);
router.put('/reviews/:id/approve', updateReviewApproval);
router.delete('/reviews/:id', deleteReview);

// 5. VIP Newsletter Subscribers
router.get('/subscribers', getAdminSubscribers);

// 6. Admin Account & Security
router.get('/profile', getAdminProfile);
router.post('/change-password', changeAdminPassword);

export default router;
