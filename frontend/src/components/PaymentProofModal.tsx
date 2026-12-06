import { useState, useRef } from 'react';
import { HiOutlineArrowUpTray, HiOutlineXMark, HiOutlineCheckCircle, HiOutlineExclamationCircle } from 'react-icons/hi2';
import { API_BASE_URL } from '../config/api';

export interface CustomerPaymentProof {
  id: string;
  original_filename: string;
  mime_type: string;
  file_size: number;
  uploaded_at: string;
  verification_status: 'pending' | 'approved' | 'rejected';
  verified_at?: string | null;
  rejection_reason?: string | null;
}

interface PaymentProofModalProps {
  orderId: string;
  orderNumber: string;
  token: string;
  onClose: () => void;
  onSuccess: () => void;
}

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024; // 5 MB
const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp', '.pdf'];

export default function PaymentProofModal({
  orderId,
  orderNumber,
  token,
  onClose,
  onSuccess,
}: PaymentProofModalProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    const file = e.target.files?.[0];
    if (!file) {
      setSelectedFile(null);
      return;
    }

    const lowerName = file.name.toLowerCase();
    const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));
    if (!hasValidExt) {
      setErrorMsg('Invalid file format. Please select a JPG, JPEG, PNG, WEBP, or PDF file.');
      setSelectedFile(null);
      return;
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      setErrorMsg('File size exceeds the 5 MB limit.');
      setSelectedFile(null);
      return;
    }

    setSelectedFile(file);
  };

  const handleCancel = () => {
    if (isUploading && xhrRef.current) {
      xhrRef.current.abort();
      xhrRef.current = null;
      setIsUploading(false);
      setUploadProgress(0);
    }
    onClose();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile || isUploading) return;

    setIsUploading(true);
    setUploadProgress(0);
    setErrorMsg(null);
    setSuccessMsg(null);

    const formData = new FormData();
    formData.append('proof', selectedFile);

    const xhr = new XMLHttpRequest();
    xhrRef.current = xhr;
    xhr.timeout = 30000;

    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable) {
        setUploadProgress(Math.round((event.loaded / event.total) * 100));
      }
    });

    xhr.addEventListener('abort', () => {
      setIsUploading(false);
      setUploadProgress(0);
      xhrRef.current = null;
    });

    xhr.addEventListener('timeout', () => {
      setIsUploading(false);
      xhrRef.current = null;
      setErrorMsg('Upload timed out. Please check your connection and try again.');
    });

    xhr.addEventListener('load', () => {
      setIsUploading(false);
      xhrRef.current = null;
      try {
        const res = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300 && res.success) {
          setSuccessMsg(res.message || 'Payment proof uploaded successfully.');
          setSelectedFile(null);
          onSuccess();
        } else {
          setErrorMsg(res.message || 'Failed to upload payment proof.');
        }
      } catch {
        setErrorMsg('Unexpected server response.');
      }
    });

    xhr.addEventListener('error', () => {
      setIsUploading(false);
      xhrRef.current = null;
      setErrorMsg('Network error while uploading payment proof.');
    });

    xhr.open('POST', `${API_BASE_URL}/api/orders/${encodeURIComponent(orderId)}/payment-proofs`);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.send(formData);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      onClick={handleCancel}
    >
      <div
        className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl border border-stone-200 space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-stone-100 pb-4">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-widest text-brand-primary">
              Bank Transfer Verification
            </span>
            <h3 className="text-lg font-heading font-bold text-stone-900 font-mono">
              {orderNumber}
            </h3>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            className="text-stone-400 hover:text-stone-700 p-1 cursor-pointer"
            aria-label="Close"
          >
            <HiOutlineXMark className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-2">
              Upload Bank Slip / Receipt (JPG, PNG, WEBP, PDF • Max 5 MB)
            </label>
            <input
              type="file"
              accept=".jpg,.jpeg,.png,.webp,.pdf"
              onChange={handleFileChange}
              disabled={isUploading}
              className="block w-full text-xs text-stone-600 file:mr-3 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-stone-900 file:text-white hover:file:bg-brand-primary cursor-pointer"
            />
            {selectedFile && (
              <p className="mt-1.5 text-[11px] text-stone-500 truncate">
                Selected: <strong className="text-stone-800">{selectedFile.name}</strong> ({(selectedFile.size / 1024).toFixed(0)} KB)
              </p>
            )}
          </div>

          {isUploading && (
            <div className="space-y-1">
              <div className="w-full bg-stone-100 rounded-full h-2 overflow-hidden">
                <div
                  className="bg-brand-primary h-2 transition-all duration-200"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
              <p className="text-[11px] text-stone-500 text-right">{uploadProgress}%</p>
            </div>
          )}

          {errorMsg && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              <HiOutlineExclamationCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
              <HiOutlineCheckCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleCancel}
              className="px-4 py-2 rounded-full border border-stone-300 text-stone-700 text-xs font-semibold hover:bg-stone-50 cursor-pointer"
            >
              {successMsg ? 'Done' : 'Cancel'}
            </button>
            {!successMsg && (
              <button
                type="submit"
                disabled={!selectedFile || isUploading}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-stone-900 hover:bg-brand-primary disabled:opacity-50 disabled:cursor-not-allowed text-white text-xs font-semibold tracking-wider uppercase transition-colors cursor-pointer"
              >
                <HiOutlineArrowUpTray className="w-3.5 h-3.5" />
                {isUploading ? 'Uploading...' : 'Submit Proof'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
