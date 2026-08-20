import React, { useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { analyzeReceiptImage } from '../../services/ai';
import { useUserData } from '../../contexts/UserDataContext';
import { useTranslation } from '../../hooks/useTranslation';
import { translations } from '../../locales';
import { Customer, Project, Receipt } from '../../types';
import { DEFAULT_CATEGORY, CATEGORY_DEFINITIONS } from '../../constants/categories';
import { MultiUploadModal } from '../../components/receipts/MultiUploadModal';
import { ReceiptDetailModal } from '../../components/receipts/ReceiptDetailModal';
import { useAuth } from '../../contexts/AuthContext';
import { resizeImageForAi } from '../../utils/image';
import { storage } from '../../services/firebase';
import { ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { convertCurrency } from '../../services/exchangeRate';
import { MatrixRain } from '../../components/animations/MatrixRain';
import { isV2Enabled, v2Upload } from '../../services/v2/client';

interface ScanDestination {
    type: 'personal' | 'invited';
    folderId?: string;
    folderName?: string;
    folderType?: 'customer' | 'project';
    ownerEmail?: string;
}

export const CameraView: React.FC = () => {
    const navigate = useNavigate();
    const { t } = useTranslation();
    const { userData, addReceipt, logSystemEvent, checkScanQuota, watchAdForExtraScan } = useUserData();
    const { currentUser, logout } = useAuth();
    const [isProcessing, setIsProcessing] = useState(false);
    const [processingStep, setProcessingStep] = useState<'idle' | 'compressing' | 'analyzing' | 'saving' | 'completed'>('idle');
    const [statusMessage, setStatusMessage] = useState('');
    const [showMultiUpload, setShowMultiUpload] = useState(false);
    const [scannedReceipt, setScannedReceipt] = useState<Receipt | null>(null);
    const cameraInputRef = useRef<HTMLInputElement>(null);

    // Ad reward state
    const [showAdRewardModal, setShowAdRewardModal] = useState(false);
    const [isWatchingAd, setIsWatchingAd] = useState(false);

    // WebRTC camera states
    const [isCameraOpen, setIsCameraOpen] = useState(false);
    const [cameraError, setCameraError] = useState<string | null>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const streamRef = useRef<MediaStream | null>(null);

    // Detect if running inside Capacitor (native app) vs web browser
    const isNativeApp = !!(window as any).Capacitor?.isNativePlatform?.() || !!(window as any).Capacitor?.isNative;
    const isDesktopWeb = !isNativeApp && !(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent));

    // Pre-scan destination selection
    const [showDestinationModal, setShowDestinationModal] = useState(false);
    const [selectedDestination, setSelectedDestination] = useState<ScanDestination>({ type: 'personal' });

    const invitedFolders = userData?.profile?.folderAccess || [];

    // Cleanup camera stream on unmount
    React.useEffect(() => {
        return () => {
            if (streamRef.current) {
                streamRef.current.getTracks().forEach(track => track.stop());
                streamRef.current = null;
            }
        };
    }, []);

    const openWebCamera = async () => {
        setCameraError(null);
        try {
            const stream = await navigator.mediaDevices.getUserMedia({
                video: { facingMode: 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } },
                audio: false,
            });
            streamRef.current = stream;
            setIsCameraOpen(true);
            // Wait for the video element to be in the DOM
            setTimeout(() => {
                if (videoRef.current) {
                    videoRef.current.srcObject = stream;
                    videoRef.current.play().catch(() => { });
                }
            }, 100);
        } catch (err: any) {
            console.error('Camera access error:', err);
            if (err.name === 'NotAllowedError') {
                setCameraError(t('scan.error.cameraPermission') || 'Kamera izni reddedildi. Tarayıcı ayarlarından kamera iznini etkinleştirin.');
            } else if (err.name === 'NotFoundError') {
                setCameraError(t('scan.error.noCamera') || 'Kamera bulunamadı. Lütfen dosyadan yükleyin.');
            } else {
                setCameraError(t('scan.error.cameraGeneral') || 'Kamera açılamadı. Lütfen dosyadan yükleyin.');
            }
        }
    };

    const closeWebCamera = () => {
        if (streamRef.current) {
            streamRef.current.getTracks().forEach(track => track.stop());
            streamRef.current = null;
        }
        setIsCameraOpen(false);
        setCameraError(null);
    };

    const captureFromWebCamera = async () => {
        if (!videoRef.current || !canvasRef.current) return;

        const video = videoRef.current;
        const canvas = canvasRef.current;
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(video, 0, 0);

        // Stop camera
        closeWebCamera();

        // Get base64 image
        const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
        const base64 = dataUrl.split(',')[1];

        const isForInvitedFolder = selectedDestination.type === 'invited';
        const quota = checkScanQuota(isForInvitedFolder);
        if (!quota.allowed) {
            if (quota.canWatchAd) {
                setShowAdRewardModal(true);
            } else {
                alert(quota.message);
            }
            return;
        }

        setIsProcessing(true);
        setProcessingStep('compressing');
        setStatusMessage(t('scan.processing.compressing'));

        try {
            // Convert base64 to blob for resizing
            const byteString = atob(base64);
            const ab = new ArrayBuffer(byteString.length);
            const ia = new Uint8Array(ab);
            for (let i = 0; i < byteString.length; i++) {
                ia[i] = byteString.charCodeAt(i);
            }
            const blob = new Blob([ab], { type: 'image/jpeg' });
            const file = new File([blob], 'camera-capture.jpg', { type: 'image/jpeg' });

            const { data, mimeType } = await resizeImageForAi(file);
            handleProcessImage(data, mimeType);
        } catch (error) {
            console.error('Web camera capture error:', error);
            setStatusMessage(t('scan.error.general'));
            setIsProcessing(false);
            setProcessingStep('idle');
        }
    };

    const handleCameraButtonClick = async () => {
        if (userData?.membership.tier === 'guest') {
            if (window.confirm(t('scan.guestUpgradePrompt'))) {
                await logout();
                navigate('/register');
            }
            return;
        }

        const isForInvitedFolder = selectedDestination.type === 'invited';
        const quota = checkScanQuota(isForInvitedFolder);
        if (!quota.allowed) {
            if (quota.canWatchAd) {
                setShowAdRewardModal(true);
            } else {
                alert(quota.message);
            }
            return;
        }

        if (isDesktopWeb) {
            openWebCamera();
        } else {
            cameraInputRef.current?.click();
        }
    };

    const handleProcessImage = async (base64Image: string, mimeType: string = 'image/jpeg') => {
        // Double check quota before processing
        // If scanning for invited folder, bypass user's quota (uses owner's quota)
        const isForInvitedFolder = selectedDestination.type === 'invited';
        const quota = checkScanQuota(isForInvitedFolder);
        if (!quota.allowed) {
            alert(quota.message);
            return;
        }

        const startTime = Date.now();
        try {
            setIsProcessing(true);
            setProcessingStep('analyzing');
            setStatusMessage(t('scan.processing.analyzing'));

            const userLang = userData?.settings?.language || 'tr';
            const resolvedLang = (userLang in translations && userLang !== 'auto') ? (userLang as 'tr' | 'en' | 'de') : 'tr';
            const aiPrompt = translations[resolvedLang]?.['ai.prompt'] || translations.tr['ai.prompt'] || '';

            // 1. Upload to Firebase Storage
            let storageUrl = '';
            if (userData?.profile.email) {
                const byteCharacters = atob(base64Image);
                const byteNumbers = new Array(byteCharacters.length);
                for (let i = 0; i < byteCharacters.length; i++) {
                    byteNumbers[i] = byteCharacters.charCodeAt(i);
                }
                const byteArray = new Uint8Array(byteNumbers);
                const blob = new Blob([byteArray], { type: mimeType });

                const ext = mimeType.split('/')[1] || 'jpg';
                const fileName = `camera_${Date.now()}.${ext}`;
                if (isV2Enabled) {
                    storageUrl = (await v2Upload(blob, fileName)).key;
                } else {
                    const filePath = `users/${userData.profile.email}/receipts/${new Date().getFullYear()}/${new Date().getMonth() + 1}/${fileName}`;
                    const storageRef = ref(storage, filePath);
                    const snapshot = await uploadBytes(storageRef, blob);
                    storageUrl = await getDownloadURL(snapshot.ref);
                }
            }

            const destination=selectedDestination.type==='invited'&&selectedDestination.folderId
                ? (selectedDestination.folderType==='customer'?{customerId:selectedDestination.folderId}:{projectId:selectedDestination.folderId})
                : undefined;
            const { receipt, usage } = await analyzeReceiptImage(base64Image, aiPrompt, mimeType,{...destination,imageKey:isV2Enabled?storageUrl:undefined});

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

            const receiptCurrency = receipt.para_birimi || userData?.settings.currency || 'TRY';
            const userCurrency = userData?.settings.currency || 'TRY';

            const newReceipt: any = {
                ...receipt,
                // NOTE: DO NOT assign 'id' here. It will be created in addReceipt.
                // This ensures the modal knows this is a NEW receipt.
                currency: receiptCurrency,
                createdAt: new Date().toISOString(),
                image_url: storageUrl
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

            setProcessingStep('completed');
            setStatusMessage(t('scan.processing.completed'));

            // Apply pre-selected destination to the receipt
            if (selectedDestination.type === 'invited' && selectedDestination.folderId) {
                if (selectedDestination.folderType === 'customer') {
                    newReceipt.customerId = selectedDestination.folderId;
                } else {
                    newReceipt.projectId = selectedDestination.folderId;
                }
            }

            setTimeout(() => {
                setIsProcessing(false);
                setProcessingStep('idle');
                setScannedReceipt(newReceipt);
            }, 1000);

        } catch (error: any) {
            console.error('Processing error:', error);
            setStatusMessage(t('scan.error.prefix') + (error.message || t('scan.error.unknown')));
            setIsProcessing(false);
            setProcessingStep('idle');
        }
    };

    const handleCameraCapture = async (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        const isForInvitedFolder = selectedDestination.type === 'invited';
        const quota = checkScanQuota(isForInvitedFolder);
        if (!quota.allowed) {
            if (quota.canWatchAd) {
                setShowAdRewardModal(true);
            } else {
                alert(quota.message);
            }
            // Reset input so user can try again if condition changes
            if (cameraInputRef.current) cameraInputRef.current.value = '';
            return;
        }

        try {
            setIsProcessing(true);
            setProcessingStep('compressing');
            setStatusMessage(t('scan.processing.compressing'));

            const { data, mimeType } = await resizeImageForAi(file);
            handleProcessImage(data, mimeType);
        } catch (error) {
            console.error('Camera capture error:', error);
            setStatusMessage(t('scan.error.general'));
            setIsProcessing(false);
            setProcessingStep('idle');
        }
    };

    const handleCancel = () => {
        navigate('/');
    };

    if (isProcessing) {
        const getProgress = () => {
            switch (processingStep) {
                case 'compressing': return 30;
                case 'analyzing': return 60;
                case 'saving': return 90;
                case 'completed': return 100;
                default: return 0;
            }
        };

        return (
            <div className="processing-overlay" style={{ background: 'var(--background)', margin: 0, padding: 0 }}>
                <MatrixRain />
                <div style={{
                    position: 'relative',
                    zIndex: 1,
                    backgroundColor: 'var(--surface-elevated)',
                    padding: '30px 40px',
                    borderRadius: '16px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    boxShadow: 'var(--shadow-glow)',
                    border: '1px solid var(--primary)',
                    backdropFilter: 'blur(4px)'
                }}>
                    <div className="spinner" style={{ fontSize: '2.5rem', marginBottom: '10px', filter: 'drop-shadow(0 0 10px var(--primary))' }}>⚙️</div>
                    <h2 style={{
                        marginTop: '0.5rem',
                        marginBottom: '1rem',
                        color: 'var(--primary)',
                        fontFamily: 'monospace',
                        textShadow: '0 0 8px var(--primary-glow)',
                        letterSpacing: '1px',
                        textTransform: 'uppercase'
                    }}>
                        {statusMessage}
                    </h2>
                    <div className="progress-container" style={{
                        width: '100%',
                        minWidth: '250px',
                        height: '6px',
                        background: 'var(--surface)',
                        border: '1px solid var(--border)',
                        borderRadius: '3px',
                        overflow: 'hidden'
                    }}>
                        <div className="progress-bar" style={{
                            width: `${getProgress()}%`,
                            height: '100%',
                            background: 'var(--primary)',
                            boxShadow: '0 0 10px var(--primary)',
                            transition: 'width 0.4s cubic-bezier(0.4, 0, 0.2, 1)'
                        }}></div>
                    </div>
                </div>
            </div>
        );
    }

    // Live camera view for desktop web
    if (isCameraOpen) {
        return (
            <div style={{
                position: 'fixed', inset: 0, background: '#000', zIndex: 9999,
                display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center'
            }}>
                <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    style={{
                        width: '100%', height: '100%', objectFit: 'contain',
                        position: 'absolute', top: 0, left: 0
                    }}
                />
                {/* Bottom controls */}
                <div style={{
                    position: 'absolute', bottom: 0, left: 0, right: 0,
                    display: 'flex', justifyContent: 'center', alignItems: 'center', gap: '24px',
                    padding: '24px', background: 'linear-gradient(transparent, rgba(0,0,0,0.8))'
                }}>
                    <button
                        onClick={closeWebCamera}
                        style={{
                            width: '50px', height: '50px', borderRadius: '50%',
                            background: 'rgba(255,255,255,0.2)', border: '2px solid rgba(255,255,255,0.5)',
                            color: '#fff', fontSize: '1.2rem', cursor: 'pointer',
                            display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}
                        title={t('common.cancel')}
                    >
                        ✕
                    </button>
                    <button
                        onClick={captureFromWebCamera}
                        style={{
                            width: '72px', height: '72px', borderRadius: '50%',
                            background: '#fff', border: '4px solid rgba(255,255,255,0.5)',
                            cursor: 'pointer', boxShadow: '0 4px 20px rgba(0,0,0,0.4)',
                            transition: 'transform 0.15s'
                        }}
                        onMouseDown={e => (e.currentTarget.style.transform = 'scale(0.9)')}
                        onMouseUp={e => (e.currentTarget.style.transform = 'scale(1)')}
                        title={t('scan.camera')}
                    />
                    <button
                        onClick={() => { closeWebCamera(); cameraInputRef.current?.click(); }}
                        style={{
                            width: '50px', height: '50px', borderRadius: '50%',
                            background: 'rgba(255,255,255,0.2)', border: '2px solid rgba(255,255,255,0.5)',
                            color: '#fff', fontSize: '1.2rem', cursor: 'pointer',
                            display: 'flex', alignItems: 'center', justifyContent: 'center'
                        }}
                        title={t('scan.multiUpload') || 'Dosyadan Yükle'}
                    >
                        📁
                    </button>
                </div>
                <canvas ref={canvasRef} style={{ display: 'none' }} />
            </div>
        );
    }

    // Camera error fallback
    if (cameraError) {
        return (
            <div className="camera-container" style={{ minHeight: '100vh', padding: '20px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
                <div style={{ textAlign: 'center', maxWidth: '400px', width: '100%', padding: '40px 20px', backgroundColor: 'var(--surface-elevated)', borderRadius: '24px', border: '1px solid var(--border)', boxShadow: '0 20px 40px rgba(0,0,0,0.2)' }}>
                    <div style={{ fontSize: '3rem', marginBottom: '16px' }}>⚠️</div>
                    <p style={{ color: 'var(--text-secondary)', marginBottom: '24px' }}>{cameraError}</p>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                        <button
                            onClick={() => { setCameraError(null); cameraInputRef.current?.click(); }}
                            className="btn btn-primary"
                            style={{ height: '50px' }}
                        >
                            📁 {t('scan.multiUpload') || 'Dosyadan Yükle'}
                        </button>
                        <button
                            onClick={() => { setCameraError(null); openWebCamera(); }}
                            className="btn btn-secondary"
                            style={{ height: '44px' }}
                        >
                            🔄 {t('common.retry') || 'Tekrar Dene'}
                        </button>
                        <button
                            onClick={handleCancel}
                            className="btn btn-secondary"
                            style={{ height: '44px' }}
                        >
                            {t('common.cancel') || 'İptal'}
                        </button>
                    </div>
                </div>
                <input
                    type="file"
                    accept="image/*"
                    onChange={handleCameraCapture}
                    style={{ display: 'none' }}
                    ref={cameraInputRef}
                />
            </div>
        );
    }

    return (
        <div className="camera-container" style={{ minHeight: '100vh', padding: '20px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
            <div style={{ textAlign: 'center', maxWidth: '400px', width: '100%', padding: '40px 20px', backgroundColor: 'var(--surface-elevated)', borderRadius: '24px', border: '1px solid var(--border)', boxShadow: '0 20px 40px rgba(0,0,0,0.2)' }}>
                <div style={{ fontSize: '4rem', marginBottom: '20px', display: 'inline-block' }}>📸</div>
                <h2 style={{ marginBottom: '10px' }}>{t('scan.howToScan')}</h2>
                <p style={{ color: 'var(--text-secondary)', marginBottom: '30px', fontSize: '0.9rem' }}>
                    {t('scan.description')}
                </p>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                    {userData?.membership?.tier === 'free' && (
                        <button
                            onClick={() => setShowAdRewardModal(true)}
                            style={{
                                background: 'linear-gradient(135deg, rgba(59, 130, 246, 0.15), rgba(147, 51, 234, 0.15))',
                                border: '1px solid rgba(59, 130, 246, 0.3)',
                                borderRadius: '12px',
                                padding: '12px 16px',
                                color: 'var(--primary)',
                                fontSize: '0.9rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                gap: '8px',
                                transition: 'all 0.2s'
                            }}
                        >
                            <span>🎬</span> Reklam İzle & +1 Fiş Hakkı Kazan
                        </button>
                    )}

                    <button
                        onClick={() => {
                            // If user has invited folders, show destination modal first
                            if (invitedFolders.length > 0) {
                                setShowDestinationModal(true);
                            } else {
                                // No invited folders, go directly to camera
                                setSelectedDestination({ type: 'personal' });
                                handleCameraButtonClick();
                            }
                        }}
                        className="btn btn-primary btn-large"
                        style={{ height: '56px', fontSize: '1rem', fontWeight: 700 }}
                    >
                        📷 {t('scan.camera')}
                    </button>

                    <button
                        onClick={() => setShowMultiUpload(true)}
                        className="btn btn-secondary"
                        style={{ height: '50px' }}
                    >
                        📑 {t('scan.multiUpload')}
                    </button>

                    <input
                        type="file"
                        accept="image/*"
                        capture={isDesktopWeb ? undefined : "environment"}
                        onChange={handleCameraCapture}
                        style={{ display: 'none' }}
                        ref={cameraInputRef}
                    />
                    <canvas ref={canvasRef} style={{ display: 'none' }} />
                </div>
            </div>

            {/* Rewarded Ad Modal */}
            {showAdRewardModal && (
                <div className="modal-overlay" onClick={() => !isWatchingAd && setShowAdRewardModal(false)}>
                    <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '400px', padding: '28px', textAlign: 'center', borderRadius: '20px' }}>
                        <div style={{ fontSize: '3.5rem', marginBottom: '12px' }}>🎁</div>
                        <h3 style={{ fontSize: '1.25rem', fontWeight: 800, marginBottom: '8px' }}>Ekstra Fiş Tarama Hakkı</h3>
                        <p style={{ color: 'var(--text-secondary)', fontSize: '0.9rem', marginBottom: '24px', lineHeight: 1.5 }}>
                            Kısa bir sponsorlu reklam izleyerek <strong>+1 fiş tarama hakkı</strong> kazanabilirsiniz (Günde maksimum 10 reklam izleyebilirsiniz).
                        </p>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            <button
                                onClick={async () => {
                                    setIsWatchingAd(true);
                                    const result = await watchAdForExtraScan();
                                    setIsWatchingAd(false);
                                    if (result.success) {
                                        setShowAdRewardModal(false);
                                        setTimeout(() => {
                                            if (isDesktopWeb) {
                                                openWebCamera();
                                            } else {
                                                cameraInputRef.current?.click();
                                            }
                                        }, 400);
                                    } else {
                                        alert(result.message);
                                    }
                                }}
                                disabled={isWatchingAd}
                                className="btn btn-primary"
                                style={{ height: '50px', fontSize: '1rem', fontWeight: 700, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px' }}
                            >
                                {isWatchingAd ? '⏳ Reklam Oynatılıyor...' : '🎬 Reklam İzle (+1 Fiş Kazan)'}
                            </button>

                            <button
                                onClick={() => { setShowAdRewardModal(false); navigate('/membership'); }}
                                className="btn btn-secondary"
                                style={{ height: '44px', fontSize: '0.9rem', color: 'var(--primary)', fontWeight: 600 }}
                            >
                                💎 Sınırsız İçin Premium'a Geç
                            </button>

                            <button
                                onClick={() => setShowAdRewardModal(false)}
                                disabled={isWatchingAd}
                                className="btn btn-secondary"
                                style={{ height: '40px', fontSize: '0.85rem' }}
                            >
                                Kapat
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showMultiUpload && (
                <MultiUploadModal
                    onClose={() => setShowMultiUpload(false)}
                />
            )}

            {/* Pre-Scan Destination Modal */}
            {showDestinationModal && (
                <div className="modal-overlay" onClick={() => setShowDestinationModal(false)}>
                    <div className="modal-content" onClick={e => e.stopPropagation()} style={{ maxWidth: '400px', padding: '24px' }}>
                        <h3 style={{ marginBottom: '16px', textAlign: 'center' }}>Bu fişi nereye kaydetmek istersiniz?</h3>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            {/* Personal Option */}
                            <button
                                onClick={() => {
                                    setSelectedDestination({ type: 'personal' });
                                    setShowDestinationModal(false);
                                    handleCameraButtonClick();
                                }}
                                className="btn btn-secondary"
                                style={{ padding: '16px', textAlign: 'left', display: 'flex', alignItems: 'center', gap: '12px' }}
                            >
                                <span style={{ fontSize: '1.5rem' }}>👤</span>
                                <div>
                                    <div style={{ fontWeight: 600 }}>Kişisel Hesabıma</div>
                                    <div style={{ fontSize: '0.85rem', opacity: 0.7 }}>Fiş kendi arşivinize kaydedilir</div>
                                </div>
                            </button>

                            {/* Invited Folders */}
                            {invitedFolders.map(folder => (
                                <button
                                    key={folder.folderId}
                                    onClick={() => {
                                        setSelectedDestination({
                                            type: 'invited',
                                            folderId: folder.folderId,
                                            folderName: folder.folderName,
                                            folderType: folder.folderType,
                                            ownerEmail: folder.invitedByEmail
                                        });
                                        setShowDestinationModal(false);
                                        handleCameraButtonClick();
                                    }}
                                    className="btn btn-secondary"
                                    style={{ padding: '16px', textAlign: 'left', display: 'flex', alignItems: 'center', gap: '12px' }}
                                >
                                    <span style={{ fontSize: '1.5rem' }}>{folder.folderType === 'customer' ? '🏢' : '📁'}</span>
                                    <div>
                                        <div style={{ fontWeight: 600 }}>{folder.folderName}</div>
                                        <div style={{ fontSize: '0.85rem', opacity: 0.7 }}>Kurumsal klasöre kaydedilir</div>
                                    </div>
                                </button>
                            ))}
                        </div>

                        <button
                            onClick={() => setShowDestinationModal(false)}
                            style={{ marginTop: '16px', width: '100%', padding: '12px', background: 'transparent', border: '1px solid var(--border)', borderRadius: '8px', cursor: 'pointer', color: 'var(--text-secondary)' }}
                        >
                            İptal
                        </button>
                    </div>
                </div>
            )}

            {scannedReceipt && (
                <ReceiptDetailModal
                    receipt={scannedReceipt}
                    onClose={() => {
                        // Confirm discard
                        if (confirm("DİKKAT: Fişi kaydetmediniz! Çıkış yaparsanız fiş kalıcı olarak SİLİNECEKTİR. Emin misiniz?")) {
                            setScannedReceipt(null);
                        }
                    }}
                    onDelete={() => setScannedReceipt(null)}
                    onSave={() => {
                        setScannedReceipt(null);
                        navigate('/receipts');
                    }}
                    currencySymbol={(() => {
                        const c = scannedReceipt.currency || userData?.settings.currency || 'TRY';
                        const map: Record<string, string> = { TRY: '₺', USD: '$', EUR: '€', GBP: '£', CHF: 'CHF' };
                        return map[c] || c;
                    })()}
                />
            )}
        </div>
    );
};
