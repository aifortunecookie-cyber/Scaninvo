import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useUserData } from '../../contexts/UserDataContext';
import { useAuth } from '../../contexts/AuthContext';
import { resizeImageForAi } from '../../utils/image';
import { analyzeReceiptImage } from '../../services/ai';
import { storage } from '../../services/firebase';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { useTranslation } from '../../hooks/useTranslation';
import { translations } from '../../locales';
import { CATEGORY_DEFINITIONS, DEFAULT_CATEGORY } from '../../constants/categories';
import { Receipt } from '../../types';
import { convertCurrency } from '../../services/exchangeRate';
import { isV2Enabled, v2Upload } from '../../services/v2/client';

interface MultiUploadModalProps {
    onClose: () => void;
    defaultCustomerId?: string;
    defaultProjectId?: string;
}

interface UploadItem {
    id: string;
    file: File;
    status: 'pending' | 'processing' | 'completed' | 'error';
    message?: string;
    previewUrl: string;
}

export const MultiUploadModal: React.FC<MultiUploadModalProps> = ({ onClose, defaultCustomerId, defaultProjectId }) => {
    const navigate = useNavigate();
    const { userData, addReceipt, logSystemEvent } = useUserData();
    const { currentUser } = useAuth();
    const { t } = useTranslation();
    const [queue, setQueue] = useState<UploadItem[]>([]);
    const [isProcessing, setIsProcessing] = useState(false);
    const [currentIndex, setCurrentIndex] = useState(0);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const cameraInputRef = useRef<HTMLInputElement>(null);

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files) {
            handleFiles(Array.from(e.target.files));
        }
    };

    const handleFiles = (files: File[]) => {
        const newItems: UploadItem[] = files.map(file => ({
            id: Math.random().toString(36).substr(2, 9),
            file,
            status: 'pending',
            previewUrl: file.type.includes('image') ? URL.createObjectURL(file) : 'https://cdn-icons-png.flaticon.com/512/337/337946.png' // PDF Icon placeholder
        }));
        setQueue(prev => [...prev, ...newItems]);
    };

    const [isDragging, setIsDragging] = useState(false);
    const onDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(true);
    };
    const onDragLeave = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
    };
    const onDrop = (e: React.DragEvent) => {
        e.preventDefault();
        setIsDragging(false);
        if (e.dataTransfer.files) {
            handleFiles(Array.from(e.dataTransfer.files));
        }
    };

    const processQueue = async () => {
        if (queue.length === 0) return;
        setIsProcessing(true);

        // Process items sequentially
        for (let i = 0; i < queue.length; i++) {
            if (queue[i].status === 'completed') continue;

            setCurrentIndex(i);

            // Update status to processing
            setQueue(prev => prev.map((item, idx) =>
                idx === i ? { ...item, status: 'processing' } : item
            ));

            try {
                const file = queue[i].file;
                let base64Data = '';
                let mimeType = file.type;
                let storageUrl = '';
                let fileToUpload: Blob | File = file;
                let fileName = file.name;

                // 1. Process File (Resize Image or Read PDF)
                if (file.type.includes('image') || file.name.toLowerCase().endsWith('.heic') || file.name.toLowerCase().endsWith('.heif')) {
                    // Use resizeImageForAi to optimize high-res mobile photos and handle HEIC
                    const resizeResult = await resizeImageForAi(file);
                    base64Data = resizeResult.data;
                    mimeType = resizeResult.mimeType;

                    // Convert base64 back to Blob for Storage Upload (to save space or use fallback)
                    const byteCharacters = atob(base64Data);
                    const byteNumbers = new Array(byteCharacters.length);
                    for (let j = 0; j < byteCharacters.length; j++) {
                        byteNumbers[j] = byteCharacters.charCodeAt(j);
                    }
                    const byteArray = new Uint8Array(byteNumbers);
                    fileToUpload = new Blob([byteArray], { type: mimeType });

                    // Update filename extension if converted to jpeg
                    if (mimeType === 'image/jpeg' && !fileName.toLowerCase().endsWith('.jpg') && !fileName.toLowerCase().endsWith('.jpeg')) {
                        fileName = fileName.replace(/\.[^/.]+$/, "") + ".jpg";
                    }

                } else if (file.type === 'application/pdf') {
                    // Simple PDF base64 conversion
                    base64Data = await new Promise((resolve, reject) => {
                        const reader = new FileReader();
                        reader.readAsDataURL(file);
                        reader.onload = () => resolve((reader.result as string).split(',')[1]);
                        reader.onerror = reject;
                    });
                    fileToUpload = file; // Upload original PDF
                } else {
                    throw new Error(t('error.unsupportedFileType'));
                }

                // 2. Upload to Firebase Storage (Resized Image or Original PDF)
                if (currentUser?.email) {
                    if (isV2Enabled) {
                        storageUrl = (await v2Upload(fileToUpload, fileName)).key;
                    } else {
                        const filePath = `users/${currentUser.email}/receipts/${new Date().getFullYear()}/${new Date().getMonth() + 1}/${Date.now()}_${fileName}`;
                        const storageRef = ref(storage, filePath);
                        const snapshot = await uploadBytes(storageRef, fileToUpload);
                        storageUrl = await getDownloadURL(snapshot.ref);
                    }
                }

                const userLang = userData?.settings?.language || 'tr';
                const resolvedLang = (userLang in translations && userLang !== 'auto') ? (userLang as 'tr' | 'en' | 'de') : 'tr';
                const aiPrompt = translations[resolvedLang]?.['ai.prompt'] || translations.tr['ai.prompt'] || '';

                const startTime = Date.now();

                // 3. AI Analysis
                const { receipt, usage } = await analyzeReceiptImage(base64Data, aiPrompt, mimeType,{customerId:defaultCustomerId,projectId:defaultProjectId,imageKey:isV2Enabled?storageUrl:undefined});

                // Kategori normalizasyonu
                // Kategori normalizasyonu
                let finalCategory = DEFAULT_CATEGORY;

                // 1. AI'dan gelen kategori kontrolü
                if (receipt.kategori) {
                    const val = receipt.kategori.toString().toLowerCase().trim();

                    // A. Tam Eşleşme (Key veya Canonical)
                    const directMatch = CATEGORY_DEFINITIONS.find(
                        c => c.key.toLowerCase() === val || c.canonical.toLowerCase() === val
                    );

                    if (directMatch) {
                        finalCategory = directMatch.canonical;
                    } else {
                        // B. Kategori Eş anlamlısı (Synonym)
                        const synonymMatch = CATEGORY_DEFINITIONS.find(c =>
                            c.synonyms?.some(s => val.includes(s.toLowerCase()))
                        );

                        if (synonymMatch) {
                            finalCategory = synonymMatch.canonical;
                        }
                    }
                }

                // 2. Eğer hala DEFAULT ise, İşletme Adından kontrol et (Fallback)
                if (finalCategory === DEFAULT_CATEGORY && receipt.isletme_adi) {
                    const merchant = receipt.isletme_adi.toString().toLowerCase();
                    const merchantMatch = CATEGORY_DEFINITIONS.find(c =>
                        c.synonyms?.some(s => merchant.includes(s.toLowerCase()))
                    );

                    if (merchantMatch) {
                        finalCategory = merchantMatch.canonical;
                    }
                }

                receipt.kategori = finalCategory;

                // Check for duplicates before saving
                if (userData?.receipts) {
                    const isDuplicate = userData.receipts.some(r => {
                        const name1 = (r.isletme_adi || '').toString().toLowerCase().trim();
                        const name2 = (receipt.isletme_adi || '').toString().toLowerCase().trim();
                        const date1 = (r.tarih || '').substring(0, 10);
                        const date2 = (receipt.tarih || '').substring(0, 10);

                        return name1 === name2 && date1 === date2 && Math.abs((r.toplam_tutar || 0) - (receipt.toplam_tutar || 0)) < 0.01 && name1.length > 0;
                    });
                    if (isDuplicate) {
                        throw new Error(t('multiUpload.duplicateError'));
                    }
                }

                const receiptCurrency = receipt.para_birimi || userData?.settings.currency || 'TRY';
                const userCurrency = userData?.settings.currency || 'TRY';

                const newReceipt: Receipt = {
                    ...receipt,
                    id: `receipt_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
                    currency: receiptCurrency,
                    createdAt: new Date().toISOString(),
                    customerId: defaultCustomerId || null,
                    projectId: defaultProjectId || null,
                    image_url: storageUrl,
                    uploadedBy: currentUser?.uid || '',
                    uploadedByName: currentUser?.displayName || currentUser?.email?.split('@')[0] || ''
                };

                // Fetch exchange rate if currency differs from user's default
                if (receiptCurrency !== userCurrency) {
                    const receiptDate = receipt.tarih ? receipt.tarih.substring(0, 10) : new Date().toISOString().substring(0, 10);
                    const conversion = await convertCurrency(
                        receipt.toplam_tutar,
                        receiptCurrency,
                        userCurrency,
                        receiptDate
                    );
                    if (conversion) {
                        newReceipt.exchangeRate = conversion.exchangeRate;
                        newReceipt.convertedAmount = conversion.convertedAmount;
                        newReceipt.targetCurrency = userCurrency;
                    }
                }

                await addReceipt(newReceipt);

                const duration = Date.now() - startTime;
                const tokenPerSecond = usage ? (usage.totalTokenCount / (duration / 1000)) : 0;

                await logSystemEvent('multi_upload_success', {
                    duration,
                    imageSize: (base64Data.length * 0.75) / 1024,
                    merchant: receipt.isletme_adi,
                    total: receipt.toplam_tutar,
                    tokenUsage: usage,
                    tokenPerSecond: tokenPerSecond.toFixed(2),
                    fileType: mimeType
                });
                setQueue(prev => prev.map((item, idx) =>
                    idx === i ? { ...item, status: 'completed' } : item
                ));
            } catch (error: any) {
                console.error('Upload error:', error);
                setQueue(prev => prev.map((item, idx) =>
                    idx === i ? { ...item, status: 'error', message: error.message || t('multiUpload.errorMessage') } : item
                ));
            }
        }

        setIsProcessing(false);

        // Auto-close and redirect if all are completed successfully
        setQueue(prevQueue => {
            const hasErrors = prevQueue.some(item => item.status === 'error');
            const hasCompleted = prevQueue.some(item => item.status === 'completed');
            if (!hasErrors && hasCompleted) {
                // Short delay to let user see "completed" status briefly
                setTimeout(() => {
                    onClose();
                    navigate('/receipts', { replace: true });
                }, 1000);
            }
            return prevQueue;
        });
    };



    // Prevent closing tab while processing
    useEffect(() => {
        const handleBeforeUnload = (e: BeforeUnloadEvent) => {
            if (isProcessing) {
                e.preventDefault();
                e.returnValue = '';
            }
        };

        window.addEventListener('beforeunload', handleBeforeUnload);
        return () => window.removeEventListener('beforeunload', handleBeforeUnload);
    }, [isProcessing]);

    // Clean up preview object URLs on unmount to prevent memory leaks
    useEffect(() => {
        return () => {
            queue.forEach(item => {
                if (item.previewUrl && item.previewUrl.startsWith('blob:')) {
                    URL.revokeObjectURL(item.previewUrl);
                }
            });
        };
    }, [queue]);

    const completedCount = queue.filter(i => i.status === 'completed').length;
    const errorCount = queue.filter(i => i.status === 'error').length;

    return (
        <div className="modal-overlay">
            <div className="modal-content" style={{ maxWidth: '600px', maxHeight: '80vh', display: 'flex', flexDirection: 'column' }}>
                <div className="modal-header">
                    <h2>{t('multiUpload.title')}</h2>
                    {!isProcessing && (
                        <button onClick={onClose} className="btn-close">×</button>
                    )}
                </div>

                <div className="modal-body" style={{ flex: 1, overflowY: 'auto' }}>
                    {isProcessing && (
                        <div className="notification notification--warning" style={{ marginBottom: '1rem' }}>
                            ⚠️ {t('multiUpload.warning')}
                        </div>
                    )}

                    <div
                        style={{
                            marginBottom: '1rem',
                            display: 'flex',
                            gap: '10px',
                            flexWrap: 'wrap',
                            border: isDragging ? '2px dashed var(--primary)' : '2px dashed transparent',
                            background: isDragging ? 'rgba(59, 130, 246, 0.1)' : 'transparent',
                            borderRadius: '12px',
                            padding: isDragging ? '20px' : '0',
                            transition: 'all 0.2s ease'
                        }}
                        onDragOver={onDragOver}
                        onDragLeave={onDragLeave}
                        onDrop={onDrop}
                    >
                        <input
                            type="file"
                            multiple
                            accept="image/*,application/pdf"
                            onChange={handleFileSelect}
                            style={{ display: 'none' }}
                            ref={fileInputRef}
                            disabled={isProcessing}
                        />
                        {/* Separate camera input with ref */}
                        <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            onChange={handleFileSelect}
                            style={{ display: 'none' }}
                            ref={cameraInputRef}
                            disabled={isProcessing}
                        />

                        <button
                            onClick={() => fileInputRef.current?.click()}
                            className="btn btn-secondary"
                            disabled={isProcessing}
                            style={{ flex: '1 1 150px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                        >
                            🖼️ {t('multiUpload.selectPhotos')} / PDF
                        </button>
                        <button
                            onClick={() => cameraInputRef.current?.click()}
                            className="btn btn-primary"
                            disabled={isProcessing}
                            style={{ flex: '1 1 150px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                        >
                            📸 {t('multiUpload.camera') || 'Camera'}
                        </button>
                    </div>

                    <div className="upload-queue" style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                        {queue.map((item, index) => (
                            <div key={item.id} style={{
                                display: 'flex',
                                alignItems: 'center',
                                gap: '1rem',
                                padding: '0.5rem',
                                background: 'rgba(255,255,255,0.05)',
                                borderRadius: '8px',
                                border: item.status === 'processing' ? '1px solid var(--primary)' : '1px solid transparent'
                            }}>
                                <img
                                    src={item.previewUrl}
                                    alt="Preview"
                                    style={{ width: '40px', height: '40px', objectFit: 'cover', borderRadius: '4px' }}
                                />
                                <div style={{ flex: 1 }}>
                                    <div style={{ fontSize: '0.9rem', marginBottom: '0.2rem' }}>
                                        {item.file.name}
                                    </div>
                                    <div style={{ fontSize: '0.8rem', color: 'var(--text-secondary)' }}>
                                        {item.status === 'pending' && t('multiUpload.pending')}
                                        {item.status === 'processing' && t('multiUpload.processing')}
                                        {item.status === 'completed' && <span style={{ color: 'var(--success)' }}>{t('multiUpload.completed')}</span>}
                                        {item.status === 'error' && <span style={{ color: 'var(--error)' }}>{item.message || t('multiUpload.error')}</span>}
                                    </div>
                                </div>
                                {item.status === 'processing' && <div className="spinner-small"></div>}
                            </div>
                        ))}
                    </div>
                </div>

                <div className="modal-footer" style={{ marginTop: '1rem', borderTop: '1px solid var(--border)', paddingTop: '1rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <div style={{ fontSize: '0.9rem', color: 'var(--text-secondary)' }}>
                            {queue.length > 0 && t('multiUpload.progress', { completed: completedCount.toString(), total: queue.length.toString() })}
                        </div>
                        <div style={{ display: 'flex', gap: '0.5rem' }}>
                            {!isProcessing && (
                                <button onClick={onClose} className="btn btn-secondary">
                                    {t('multiUpload.close')}
                                </button>
                            )}
                            <button
                                onClick={processQueue}
                                className="btn btn-primary"
                                disabled={isProcessing || queue.length === 0 || queue.every(i => i.status === 'completed')}
                            >
                                {isProcessing ? t('multiUpload.processing') : t('multiUpload.start')}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};
