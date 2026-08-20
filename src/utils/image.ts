/**
 * Resizes an image to a maximum width or height to optimize for AI processing
 * @param file The original image file
 * @param maxWidth Maximum width in pixels
 * @param maxHeight Maximum height in pixels
 * @returns A promise that resolves to an object containing the image data (base64) and mimeType
 */
export async function resizeImageForAi(file: File, maxWidth = 720, maxHeight = 1280): Promise<{ data: string; mimeType: string }> {
    // 1. Handle HEIC/HEIF files (unchanged)
    let imageFile = file;
    if (file.type === 'image/heic' || file.type === 'image/heif' || file.name.toLowerCase().endsWith('.heic') || file.name.toLowerCase().endsWith('.heif')) {
        try {
            // HEIC dönüştürücü yaklaşık 1,3 MB'tır; yalnızca gerçekten gerektiğinde indir.
            const { default: heic2any } = await import('heic2any');
            const convertedBlob = await heic2any({
                blob: file,
                toType: 'image/jpeg',
                quality: 0.6
            });
            const blob = Array.isArray(convertedBlob) ? convertedBlob[0] : convertedBlob;
            imageFile = new File([blob], file.name.replace(/\.(heic|heif)$/i, '.jpg'), { type: 'image/jpeg' });
        } catch (error) {
            console.warn('HEIC conversion failed, falling back to original file:', error);
        }
    }

    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.readAsDataURL(imageFile);
        reader.onload = (event) => {
            const img = new Image();
            img.src = event.target?.result as string;
            img.onload = () => {
                const canvas = document.createElement('canvas');
                let width = img.width;
                let height = img.height;

                // Calculate new dimensions
                if (width > height) {
                    if (width > maxWidth) {
                        height = Math.round((height * maxWidth) / width);
                        width = maxWidth;
                    }
                } else {
                    if (height > maxHeight) {
                        width = Math.round((width * maxHeight) / height);
                        height = maxHeight;
                    }
                }

                canvas.width = width;
                canvas.height = height;
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    resolve({ data: (event.target?.result as string).split(',')[1], mimeType: file.type });
                    return;
                }

                // Draw image
                ctx.drawImage(img, 0, 0, width, height);

                // Apply simple contrast enhancement for text readability
                // This helps with faded receipts (toner save mode)
                try {
                    const imageData = ctx.getImageData(0, 0, width, height);
                    const data = imageData.data;
                    const contrast = 1.2; // 20% contrast increase
                    const intercept = 128 * (1 - contrast);

                    for (let i = 0; i < data.length; i += 4) {
                        data[i] = data[i] * contrast + intercept;     // R
                        data[i + 1] = data[i + 1] * contrast + intercept; // G
                        data[i + 2] = data[i + 2] * contrast + intercept; // B
                    }
                    ctx.putImageData(imageData, 0, 0);
                } catch (e) {
                    console.warn('Contrast adjustment failed', e);
                }

                const dataUrl = canvas.toDataURL('image/jpeg', 0.45);
                resolve({ data: dataUrl.split(',')[1], mimeType: 'image/jpeg' });
            };

            // If image fails to load (e.g. browser doesn't support HEIC and heic2any failed), return original content
            img.onerror = () => {
                console.warn('Image load failed (browser unsupported?), using original file.');
                const originalBase64 = (event.target?.result as string).split(',')[1];
                resolve({ data: originalBase64, mimeType: file.type });
            };
        };
        reader.onerror = () => reject(new Error('Failed to read file'));
    });
}
