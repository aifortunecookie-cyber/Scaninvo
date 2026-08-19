import React, { useState, useEffect, useRef } from 'react';

interface PullToRefreshProps {
    onRefresh: () => Promise<void>;
    children: React.ReactNode;
}

export const PullToRefresh: React.FC<PullToRefreshProps> = ({ onRefresh, children }) => {
    const [pullDistance, setPullDistance] = useState(0);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const startY = useRef(0);
    const isPulling = useRef(false);

    // Config
    const pullResistance = 2.5;
    const maxPullDistance = 120;
    const triggerDistance = 60;

    useEffect(() => {
        // We only want pull to refresh on mobile devices or touch screens
        if (!('ontouchstart' in window)) return;

        const handleTouchStart = (e: TouchEvent) => {
            // Only allow pull-to-refresh if we are at the top of the window
            if (window.scrollY <= 0) {
                startY.current = e.touches[0].clientY;
                isPulling.current = true;
            }
        };

        const handleTouchMove = (e: TouchEvent) => {
            if (!isPulling.current || isRefreshing) return;

            const currentY = e.touches[0].clientY;
            let distance = (currentY - startY.current) / pullResistance;

            // Only pull down
            if (distance > 0 && window.scrollY <= 0) {
                // Prevent over-scrolling body native behavior
                if (e.cancelable) e.preventDefault();

                distance = Math.min(distance, maxPullDistance);
                setPullDistance(distance);
            } else {
                // If user scrolls up, cancel pull
                isPulling.current = false;
                setPullDistance(0);
            }
        };

        const handleTouchEnd = async () => {
            if (!isPulling.current) return;
            isPulling.current = false;

            if (pullDistance >= triggerDistance && !isRefreshing) {
                setIsRefreshing(true);
                // Snap to trigger point
                setPullDistance(triggerDistance);
                try {
                    await onRefresh();
                } catch (err) {
                    console.error('Refresh failed', err);
                } finally {
                    setIsRefreshing(false);
                    setPullDistance(0);
                }
            } else {
                setPullDistance(0);
            }
        };

        document.addEventListener('touchstart', handleTouchStart, { passive: false });
        document.addEventListener('touchmove', handleTouchMove, { passive: false });
        document.addEventListener('touchend', handleTouchEnd);

        return () => {
            document.removeEventListener('touchstart', handleTouchStart);
            document.removeEventListener('touchmove', handleTouchMove);
            document.removeEventListener('touchend', handleTouchEnd);
        };
    }, [pullDistance, isRefreshing, onRefresh]);

    return (
        <div style={{ position: 'relative', width: '100%', minHeight: '100vh' }}>
            {/* Pull Indicator */}
            <div
                style={{
                    position: 'absolute',
                    top: 0,
                    left: 0,
                    right: 0,
                    height: `${pullDistance}px`,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                    transition: isPulling.current ? 'none' : 'height 0.3s ease',
                    zIndex: 100,
                    opacity: Math.min(pullDistance / triggerDistance, 1),
                    pointerEvents: 'none'
                }}
            >
                {isRefreshing ? (
                    <div className="spinner" style={{ fontSize: '1.5rem', color: 'var(--primary)', filter: 'drop-shadow(0 0 5px var(--primary-glow))' }}>⚙️</div>
                ) : (
                    <div style={{
                        transform: `rotate(${Math.min((pullDistance / triggerDistance) * 180, 180)}deg)`,
                        fontSize: '1.5rem',
                        transition: isPulling.current ? 'none' : 'transform 0.3s ease',
                        color: 'var(--text-secondary)'
                    }}>
                        ↓
                    </div>
                )}
            </div>
            {/* Content Wrapper */}
            <div style={{
                transform: `translateY(${pullDistance}px)`,
                transition: isPulling.current ? 'none' : 'transform 0.3s ease',
                minHeight: '100vh'
            }}>
                {children}
            </div>
        </div>
    );
};
