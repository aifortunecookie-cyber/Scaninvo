import React, { useEffect, useRef } from 'react';

export const MatrixRain: React.FC = () => {
    const canvasRef = useRef<HTMLCanvasElement>(null);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Set canvas to full window
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;

        // Characters to use in the Matrix stream (mixing numbers, tech, and receipt stuff)
        const chars = '0123456789KDV%₺$€TOTALTAXRECEIPT'.split('');

        const fontSize = 14;
        const columns = canvas.width / fontSize;

        // An array of drops - one per column
        const drops: number[] = [];
        for (let x = 0; x < columns; x++) {
            drops[x] = 1;
        }

        const draw = () => {
            const isLightMode = document.documentElement.getAttribute('data-theme') === 'light';

            // Fading background
            ctx.fillStyle = isLightMode ? 'rgba(248, 250, 252, 0.05)' : 'rgba(0, 0, 0, 0.05)';
            ctx.fillRect(0, 0, canvas.width, canvas.height);

            // Cyberpunk text (Neon Blue/Cyan for dark, Bright Blue for light)
            ctx.fillStyle = isLightMode ? '#0066FF' : '#00f3ff';
            ctx.font = fontSize + 'px monospace';

            for (let i = 0; i < drops.length; i++) {
                const text = chars[Math.floor(Math.random() * chars.length)];

                // Draw the character
                ctx.fillText(text, i * fontSize, drops[i] * fontSize);

                // Reset drop to top randomly
                if (drops[i] * fontSize > canvas.height && Math.random() > 0.975) {
                    drops[i] = 0;
                }

                // Move drop down
                drops[i]++;
            }
        };

        const interval = setInterval(draw, 33);

        const handleResize = () => {
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
        };

        window.addEventListener('resize', handleResize);

        return () => {
            clearInterval(interval);
            window.removeEventListener('resize', handleResize);
        };
    }, []);

    return (
        <canvas
            ref={canvasRef}
            style={{
                position: 'fixed',
                top: 0,
                left: 0,
                width: '100%',
                height: '100%',
                zIndex: -1,
                opacity: 0.3
            }}
        />
    );
};
