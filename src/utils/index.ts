import { Capacitor } from '@capacitor/core';
import { MembershipInfo, EnvRecord } from '../types';

export function detectRuntimeMembershipPlatform(): MembershipInfo['platform'] {
    try {
        const platform = Capacitor?.getPlatform?.();
        if (platform === 'android' || platform === 'ios') {
            return platform;
        }
    } catch (error) {
        console.warn('Membership platform detection failed, defaulting to web:', error);
    }
    return 'web';
}

export const runtimeMembershipPlatform: MembershipInfo['platform'] = detectRuntimeMembershipPlatform();

export function getEnvValue(...keys: string[]): string | null {
    const sources: EnvRecord[] = [];
    if (typeof import.meta !== 'undefined' && (import.meta as any).env) {
        sources.push((import.meta as any).env as EnvRecord);
    }
    if (typeof process !== 'undefined' && process.env) {
        sources.push(process.env as EnvRecord);
    }

    for (const key of keys) {
        for (const source of sources) {
            const raw = source?.[key];
            if (typeof raw === 'string' && raw.trim().length > 0) {
                return raw;
            }
        }
    }
    return null;
}
