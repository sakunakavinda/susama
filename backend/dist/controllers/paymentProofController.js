"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.rejectPaymentProof = exports.approvePaymentProof = exports.getAdminProofFile = exports.getAdminOrderProofs = exports.getCustomerOrderProofs = exports.uploadPaymentProof = exports.handlePaymentProofUpload = void 0;
const crypto_1 = __importDefault(require("crypto"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const multer_1 = __importDefault(require("multer"));
const db_1 = require("../config/db");
const DEFAULT_MAX_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_ALLOWED_CONFIG_BYTES = 25 * 1024 * 1024; // 25 MB cap
const rawMaxBytes = Number(process.env.PAYMENT_PROOF_MAX_BYTES);
const MAX_PROOF_SIZE_BYTES = Number.isInteger(rawMaxBytes) && rawMaxBytes > 0 && rawMaxBytes <= MAX_ALLOWED_CONFIG_BYTES
    ? rawMaxBytes
    : DEFAULT_MAX_BYTES;
const PRIVATE_PROOF_DIR = path_1.default.resolve(__dirname, '../../private_uploads/payment_proofs');
if (!fs_1.default.existsSync(PRIVATE_PROOF_DIR)) {
    fs_1.default.mkdirSync(PRIVATE_PROOF_DIR, { recursive: true });
}
const ALLOWED_EXTENSIONS = {
    '.jpg': ['image/jpeg'],
    '.jpeg': ['image/jpeg'],
    '.png': ['image/png'],
    '.webp': ['image/webp'],
    '.pdf': ['application/pdf']
};
function validateFileSignature(buffer, ext) {
    if (buffer.length < 12)
        return false;
    if (ext === '.jpg' || ext === '.jpeg') {
        return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    }
    if (ext === '.png') {
        return (buffer[0] === 0x89 &&
            buffer[1] === 0x50 &&
            buffer[2] === 0x4e &&
            buffer[3] === 0x47 &&
            buffer[4] === 0x0d &&
            buffer[5] === 0x0a &&
            buffer[6] === 0x1a &&
            buffer[7] === 0x0a);
    }
    if (ext === '.webp') {
        return (buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
            buffer.subarray(8, 12).toString('ascii') === 'WEBP');
    }
    if (ext === '.pdf') {
        return buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    }
    return false;
}
const uploadMiddleware = (0, multer_1.default)({
    storage: multer_1.default.memoryStorage(),
    limits: { fileSize: MAX_PROOF_SIZE_BYTES }
}).single('proof');
const handlePaymentProofUpload = (req, res, next) => {
    uploadMiddleware(req, res, (err) => {
        if (err instanceof multer_1.default.MulterError) {
            if (err.code === 'LIMIT_FILE_SIZE') {
                return res.status(413).json({
                    success: false,
                    message: `File is too large. Maximum allowed size is ${Math.round(MAX_PROOF_SIZE_BYTES / (1024 * 1024))} MB.`
                });
            }
            return res.status(400).json({
                success: false,
                message: 'Invalid file upload request.'
            });
        }
        if (err) {
            console.error('Unexpected upload middleware error:', err);
            return res.status(400).json({
                success: false,
                message: 'Failed to process uploaded file.'
            });
        }
        next();
    });
};
exports.handlePaymentProofUpload = handlePaymentProofUpload;
// 1. Customer: Upload payment proof for an existing bank-transfer order (transactional)
const uploadPaymentProof = async (req, res) => {
    let connection = null;
    let txStarted = false;
    let savedFilePath = null;
    try {
        const customerId = req.customer?.id;
        const { orderId } = req.params;
        const file = req.file;
        if (!customerId) {
            return res.status(401).json({ success: false, message: 'Authentication required.' });
        }
        if (!file) {
            return res.status(400).json({ success: false, message: 'Please attach a payment proof file.' });
        }
        const ext = path_1.default.extname(file.originalname || '').toLowerCase();
        const allowedMimes = ALLOWED_EXTENSIONS[ext];
        if (!allowedMimes || !allowedMimes.includes(file.mimetype)) {
            return res.status(400).json({
                success: false,
                message: 'Invalid file type. Allowed formats: JPG, JPEG, PNG, WEBP, PDF.'
            });
        }
        if (!validateFileSignature(file.buffer, ext)) {
            return res.status(400).json({
                success: false,
                message: 'File content does not match the declared file type.'
            });
        }
        connection = await db_1.pool.getConnection();
        await connection.beginTransaction();
        txStarted = true;
        const [orders] = await connection.query(`SELECT id, customer_id, payment_method, payment_status, order_status
       FROM orders
       WHERE id = ? OR order_number = ?
       LIMIT 1
       FOR UPDATE`, [orderId, orderId]);
        if (!orders || orders.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: 'Order not found.' });
        }
        const order = orders[0];
        if (order.customer_id !== customerId) {
            await connection.rollback();
            return res.status(403).json({ success: false, message: 'You do not have permission to access this order.' });
        }
        if (order.payment_method !== 'bank_transfer') {
            await connection.rollback();
            return res.status(400).json({
                success: false,
                message: 'Payment proofs are only accepted for bank transfer orders.'
            });
        }
        if (order.order_status === 'cancelled') {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: 'Cannot upload payment proof for a cancelled order.'
            });
        }
        if (order.payment_status !== 'pending_verification') {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: `Cannot upload payment proof when payment status is '${order.payment_status}'.`
            });
        }
        const [pendingProofs] = await connection.query(`SELECT id FROM payment_proofs WHERE order_id = ? AND verification_status = 'pending' LIMIT 1 FOR UPDATE`, [order.id]);
        if (pendingProofs && pendingProofs.length > 0) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: 'A payment proof is already pending verification for this order.'
            });
        }
        const storageFilename = `${crypto_1.default.randomUUID()}${ext}`;
        savedFilePath = path_1.default.join(PRIVATE_PROOF_DIR, storageFilename);
        await fs_1.default.promises.writeFile(savedFilePath, file.buffer);
        const proofId = crypto_1.default.randomUUID();
        const safeOriginalName = path_1.default.basename(file.originalname || `proof${ext}`).slice(0, 255);
        await connection.query(`INSERT INTO payment_proofs (
        id, order_id, file_path, original_filename, mime_type, file_size, verification_status
      ) VALUES (?, ?, ?, ?, ?, ?, 'pending')`, [proofId, order.id, storageFilename, safeOriginalName, file.mimetype, file.size]);
        await connection.commit();
        return res.status(201).json({
            success: true,
            message: 'Payment proof uploaded successfully and is pending verification.',
            data: {
                id: proofId,
                original_filename: safeOriginalName,
                mime_type: file.mimetype,
                file_size: file.size,
                verification_status: 'pending'
            }
        });
    }
    catch (error) {
        if (connection && txStarted) {
            try {
                await connection.rollback();
            }
            catch (rbErr) {
                console.error('Rollback error during payment proof upload:', rbErr);
            }
        }
        if (savedFilePath && fs_1.default.existsSync(savedFilePath)) {
            try {
                await fs_1.default.promises.unlink(savedFilePath);
            }
            catch (unlinkErr) {
                console.error('Failed to clean up orphaned payment proof file:', unlinkErr);
            }
        }
        console.error('Error uploading payment proof:', error);
        return res.status(500).json({ success: false, message: 'Failed to upload payment proof.' });
    }
    finally {
        if (connection)
            connection.release();
    }
};
exports.uploadPaymentProof = uploadPaymentProof;
// 2. Customer: Get payment proof statuses for own order
const getCustomerOrderProofs = async (req, res) => {
    try {
        const customerId = req.customer?.id;
        const { orderId } = req.params;
        if (!customerId) {
            return res.status(401).json({ success: false, message: 'Authentication required.' });
        }
        const [orders] = await db_1.pool.query(`SELECT id, customer_id FROM orders WHERE id = ? OR order_number = ? LIMIT 1`, [orderId, orderId]);
        if (!orders || orders.length === 0) {
            return res.status(404).json({ success: false, message: 'Order not found.' });
        }
        if (orders[0].customer_id !== customerId) {
            return res.status(403).json({ success: false, message: 'You do not have permission to access this order.' });
        }
        const [proofs] = await db_1.pool.query(`SELECT id, original_filename, mime_type, file_size, uploaded_at, verification_status, verified_at, rejection_reason
       FROM payment_proofs
       WHERE order_id = ?
       ORDER BY uploaded_at DESC`, [orders[0].id]);
        return res.json({ success: true, data: proofs });
    }
    catch (error) {
        console.error('Error fetching customer payment proofs:', error);
        return res.status(500).json({ success: false, message: 'Failed to fetch payment proofs.' });
    }
};
exports.getCustomerOrderProofs = getCustomerOrderProofs;
// 3. Admin: List proofs for an order
const getAdminOrderProofs = async (req, res) => {
    try {
        const { orderId } = req.params;
        const [orders] = await db_1.pool.query(`SELECT id FROM orders WHERE id = ? OR order_number = ? LIMIT 1`, [orderId, orderId]);
        if (!orders || orders.length === 0) {
            return res.status(404).json({ success: false, message: 'Order not found.' });
        }
        const [proofs] = await db_1.pool.query(`SELECT pp.id, pp.order_id, pp.original_filename, pp.mime_type, pp.file_size,
              pp.uploaded_at, pp.verification_status, pp.verified_by, pp.verified_at, pp.rejection_reason,
              au.name AS verified_by_name
       FROM payment_proofs pp
       LEFT JOIN admin_users au ON pp.verified_by = au.id
       WHERE pp.order_id = ?
       ORDER BY pp.uploaded_at DESC`, [orders[0].id]);
        return res.json({ success: true, data: proofs });
    }
    catch (error) {
        console.error('Error fetching admin order payment proofs:', error);
        return res.status(500).json({ success: false, message: 'Failed to fetch payment proofs.' });
    }
};
exports.getAdminOrderProofs = getAdminOrderProofs;
// 4. Admin: Retrieve proof file securely (no public static URL)
const getAdminProofFile = async (req, res) => {
    try {
        const { proofId } = req.params;
        const [rows] = await db_1.pool.query(`SELECT id, file_path, original_filename, mime_type FROM payment_proofs WHERE id = ? LIMIT 1`, [proofId]);
        if (!rows || rows.length === 0) {
            return res.status(404).json({ success: false, message: 'Payment proof not found.' });
        }
        const proof = rows[0];
        const STRICT_UUID_FILENAME_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|jpeg|png|webp|pdf)$/i;
        if (typeof proof.file_path !== 'string' || !STRICT_UUID_FILENAME_RE.test(proof.file_path)) {
            return res.status(403).json({ success: false, message: 'Invalid payment proof storage reference.' });
        }
        const resolvedPath = path_1.default.resolve(PRIVATE_PROOF_DIR, proof.file_path);
        if (!resolvedPath.startsWith(PRIVATE_PROOF_DIR + path_1.default.sep)) {
            return res.status(403).json({ success: false, message: 'Access denied.' });
        }
        if (!fs_1.default.existsSync(resolvedPath) || !fs_1.default.statSync(resolvedPath).isFile()) {
            return res.status(404).json({ success: false, message: 'Payment proof file not found on server.' });
        }
        const sanitizedHeaderFilename = path_1.default
            .basename(proof.original_filename || 'payment-proof')
            .replace(/["\r\n\\]/g, '_');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Content-Type', proof.mime_type);
        res.setHeader('Content-Disposition', `inline; filename="${sanitizedHeaderFilename}"`);
        return res.sendFile(resolvedPath);
    }
    catch (error) {
        console.error('Error serving payment proof file:', error);
        return res.status(500).json({ success: false, message: 'Failed to retrieve payment proof file.' });
    }
};
exports.getAdminProofFile = getAdminProofFile;
// 5. Admin: Approve a pending payment proof (transactional)
const approvePaymentProof = async (req, res) => {
    let connection = null;
    let txStarted = false;
    try {
        const { proofId } = req.params;
        const adminId = req.admin?.id;
        if (!adminId) {
            return res.status(401).json({ success: false, message: 'Administrator authentication required.' });
        }
        connection = await db_1.pool.getConnection();
        await connection.beginTransaction();
        txStarted = true;
        // Look up associated order_id first, then lock order -> proof consistently
        const [proofLookup] = await connection.query(`SELECT order_id FROM payment_proofs WHERE id = ? LIMIT 1`, [proofId]);
        if (!proofLookup || proofLookup.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: 'Payment proof not found.' });
        }
        const [orderRows] = await connection.query(`SELECT id, order_status, payment_status, payment_method
       FROM orders
       WHERE id = ?
       LIMIT 1
       FOR UPDATE`, [proofLookup[0].order_id]);
        if (!orderRows || orderRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: 'Associated order not found.' });
        }
        const [proofRows] = await connection.query(`SELECT id, order_id, verification_status
       FROM payment_proofs
       WHERE id = ?
       LIMIT 1
       FOR UPDATE`, [proofId]);
        if (!proofRows || proofRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: 'Payment proof not found.' });
        }
        const proof = proofRows[0];
        if (proof.verification_status !== 'pending') {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: `Cannot approve proof in '${proof.verification_status}' status.`
            });
        }
        const order = orderRows[0];
        if (order.payment_method !== 'bank_transfer') {
            await connection.rollback();
            return res.status(409).json({ success: false, message: 'Order is not a bank transfer order.' });
        }
        if (order.order_status === 'cancelled') {
            await connection.rollback();
            return res.status(409).json({ success: false, message: 'Cannot approve proof for a cancelled order.' });
        }
        if (order.payment_status !== 'pending_verification') {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: `Cannot approve proof when order payment status is '${order.payment_status}'.`
            });
        }
        const [alreadyApproved] = await connection.query(`SELECT id FROM payment_proofs WHERE order_id = ? AND verification_status = 'approved' LIMIT 1 FOR UPDATE`, [order.id]);
        if (alreadyApproved && alreadyApproved.length > 0) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: 'An approved payment proof already exists for this order.'
            });
        }
        const [pendingList] = await connection.query(`SELECT id FROM payment_proofs WHERE order_id = ? AND verification_status = 'pending' FOR UPDATE`, [order.id]);
        if (pendingList && pendingList.length > 1) {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: 'Multiple pending payment proofs exist for this order. Resolve ambiguity before approving.'
            });
        }
        await connection.query(`UPDATE payment_proofs
       SET verification_status = 'approved',
           verified_by = ?,
           verified_at = CURRENT_TIMESTAMP,
           rejection_reason = NULL
       WHERE id = ?`, [adminId, proof.id]);
        await connection.query(`UPDATE orders
       SET payment_status = 'paid',
           updated_at = NOW()
       WHERE id = ?`, [order.id]);
        await connection.query(`INSERT INTO order_status_history (
        id, order_id, previous_order_status, new_order_status, previous_payment_status, new_payment_status, changed_by, note
      ) VALUES (?, ?, ?, ?, ?, 'paid', ?, ?)`, [
            crypto_1.default.randomUUID(),
            order.id,
            order.order_status,
            order.order_status,
            order.payment_status,
            adminId,
            `Bank transfer payment proof approved (${proof.id})`
        ]);
        await connection.commit();
        return res.json({
            success: true,
            message: 'Payment proof approved and order marked as paid.'
        });
    }
    catch (error) {
        if (connection && txStarted) {
            try {
                await connection.rollback();
            }
            catch (rbErr) {
                console.error('Rollback error during payment proof approval:', rbErr);
            }
        }
        console.error('Error approving payment proof:', error);
        return res.status(500).json({ success: false, message: 'Failed to approve payment proof.' });
    }
    finally {
        if (connection)
            connection.release();
    }
};
exports.approvePaymentProof = approvePaymentProof;
// 6. Admin: Reject a pending payment proof (transactional, preserves file & order status)
const rejectPaymentProof = async (req, res) => {
    let connection = null;
    let txStarted = false;
    try {
        const { proofId } = req.params;
        const { rejection_reason } = req.body;
        const adminId = req.admin?.id;
        if (!adminId) {
            return res.status(401).json({ success: false, message: 'Administrator authentication required.' });
        }
        if (typeof rejection_reason !== 'string') {
            return res.status(400).json({ success: false, message: 'Rejection reason must be a string.' });
        }
        const trimmedReason = rejection_reason.trim();
        if (!trimmedReason) {
            return res.status(400).json({ success: false, message: 'A rejection reason is required.' });
        }
        if (trimmedReason.length > 500) {
            return res.status(400).json({
                success: false,
                message: 'Rejection reason must not exceed 500 characters.'
            });
        }
        connection = await db_1.pool.getConnection();
        await connection.beginTransaction();
        txStarted = true;
        const [proofRows] = await connection.query(`SELECT id, verification_status
       FROM payment_proofs
       WHERE id = ?
       LIMIT 1
       FOR UPDATE`, [proofId]);
        if (!proofRows || proofRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({ success: false, message: 'Payment proof not found.' });
        }
        if (proofRows[0].verification_status !== 'pending') {
            await connection.rollback();
            return res.status(409).json({
                success: false,
                message: `Cannot reject proof in '${proofRows[0].verification_status}' status.`
            });
        }
        await connection.query(`UPDATE payment_proofs
       SET verification_status = 'rejected',
           verified_by = ?,
           verified_at = CURRENT_TIMESTAMP,
           rejection_reason = ?
       WHERE id = ?`, [adminId, trimmedReason, proofId]);
        await connection.commit();
        return res.json({
            success: true,
            message: 'Payment proof rejected.'
        });
    }
    catch (error) {
        if (connection && txStarted) {
            try {
                await connection.rollback();
            }
            catch (rbErr) {
                console.error('Rollback error during payment proof rejection:', rbErr);
            }
        }
        console.error('Error rejecting payment proof:', error);
        return res.status(500).json({ success: false, message: 'Failed to reject payment proof.' });
    }
    finally {
        if (connection)
            connection.release();
    }
};
exports.rejectPaymentProof = rejectPaymentProof;
