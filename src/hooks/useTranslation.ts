import { useState, useEffect } from 'react';
import { useUserData } from '../contexts/UserDataContext';
import { useAuth } from '../contexts/AuthContext';
import { translations } from '../locales';
import { LanguageCode } from '../types';

export const useTranslation = () => {
    const { userData, updateSettings } = useUserData();
    const { currentUser } = useAuth();

    // selectedLanguage is what the user chose ('auto', 'tr', 'en', 'de')
    const [selectedLanguage, setSelectedLanguage] = useState<LanguageCode>('auto');
    // activeLanguage is the actual resolved language ('tr', 'en', 'de')
    const [activeLanguage, setActiveLanguage] = useState<'tr' | 'en' | 'de'>('tr');

    const isGuest = currentUser?.isAnonymous === true;

    // Function to resolve 'auto' to an actual language
    const resolveAutoLanguage = (): 'tr' | 'en' | 'de' => {
        try {
            const browserLang = navigator.language.split('-')[0];
            return ['tr', 'en', 'de'].includes(browserLang) ? browserLang as 'tr' | 'en' | 'de' : 'tr';
        } catch (e) {
            return 'tr';
        }
    };

    // Update activeLanguage whenever selectedLanguage changes
    useEffect(() => {
        if (selectedLanguage === 'auto') {
            setActiveLanguage(resolveAutoLanguage());
        } else {
            setActiveLanguage(selectedLanguage as 'tr' | 'en' | 'de');
        }
    }, [selectedLanguage]);

    // Initialize from localStorage
    useEffect(() => {
        const storedLang = localStorage.getItem('app_language') as LanguageCode;
        if (storedLang && ['auto', 'tr', 'en', 'de'].includes(storedLang)) {
            setSelectedLanguage(storedLang);
        } else {
            setSelectedLanguage('auto');
            localStorage.setItem('app_language', 'auto');
        }
    }, []);

    // Sync with user data if logged in (skip for guests — they use localStorage only)
    useEffect(() => {
        if (!isGuest && userData?.settings?.language) {
            setSelectedLanguage(userData.settings.language);
            localStorage.setItem('app_language', userData.settings.language);
        }
    }, [userData?.settings?.language, isGuest]);

    const language = selectedLanguage;

    // Listen for language change events from other components
    useEffect(() => {
        const handleLanguageChange = (e: CustomEvent<LanguageCode>) => {
            if (e.detail && ['auto', 'tr', 'en', 'de'].includes(e.detail) && e.detail !== selectedLanguage) {
                setSelectedLanguage(e.detail);
            }
        };

        window.addEventListener('language-change' as any, handleLanguageChange as any);
        return () => {
            window.removeEventListener('language-change' as any, handleLanguageChange as any);
        };
    }, [selectedLanguage]);

    const setLanguage = async (lang: LanguageCode) => {
        setSelectedLanguage(lang);
        localStorage.setItem('app_language', lang);

        // Dispatch event to notify other components
        const event = new CustomEvent('language-change', { detail: lang });
        window.dispatchEvent(event);

        // If logged in (not guest), update user settings in Firestore
        if (userData && !isGuest) {
            await updateSettings({ language: lang } as any);
        }
    };

    const t = (key: string, params?: Record<string, string | number>) => {
        const langTranslations = translations[activeLanguage] || translations['tr'];
        let text = langTranslations[key] || translations['tr'][key] || key;

        if (params) {
            Object.entries(params).forEach(([paramKey, paramValue]) => {
                text = text.replace(`{{${paramKey}}}`, String(paramValue));
            });
        }

        return text;
    };

    return { t, language, setLanguage };
};
