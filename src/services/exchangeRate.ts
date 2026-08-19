/**
 * Exchange Rate Service
 * Uses Frankfurter API (free, no API key, ECB data)
 * https://frankfurter.dev
 * Fallback to Open Er-API (exchangerate-api.com) and jsdelivr CDN
 */

const CACHE_KEY = 'exchangeRateCache';
const CACHE_TTL = 24 * 60 * 60 * 1000; // 24 hours

interface CacheEntry {
    rate: number;
    timestamp: number;
}

interface RateCache {
    [key: string]: CacheEntry;
}

function getCache(): RateCache {
    try {
        const raw = localStorage.getItem(CACHE_KEY);
        return raw ? JSON.parse(raw) : {};
    } catch {
        return {};
    }
}

function setCache(key: string, rate: number): void {
    try {
        const cache = getCache();
        cache[key] = { rate, timestamp: Date.now() };

        // Prune old entries (keep last 100)
        const entries = Object.entries(cache);
        if (entries.length > 100) {
            const sorted = entries.sort((a, b) => b[1].timestamp - a[1].timestamp);
            const pruned = Object.fromEntries(sorted.slice(0, 100));
            localStorage.setItem(CACHE_KEY, JSON.stringify(pruned));
        } else {
            localStorage.setItem(CACHE_KEY, JSON.stringify(cache));
        }
    } catch {
        // Silent fail on storage errors
    }
}

/**
 * Fetches the exchange rate for a given date.
 * @param from - Source currency ISO code (e.g., 'EUR')
 * @param to - Target currency ISO code (e.g., 'TRY')
 * @param date - Date string in YYYY-MM-DD format
 * @returns Exchange rate (e.g., 25.49 means 1 EUR = 25.49 TRY), or null on error
 */
export async function getExchangeRate(
    from: string,
    to: string,
    date: string
): Promise<number | null> {
    if (from === to) return 1;

    const cacheKey = `${from}_${to}_${date}`;

    // Check cache first
    const cache = getCache();
    const cached = cache[cacheKey];
    if (cached && (Date.now() - cached.timestamp) < CACHE_TTL) {
        return cached.rate;
    }

    try {
        // Primary API: Frankfurter - historical rate
        const response = await fetch(
            `https://api.frankfurter.app/${date}?from=${from}&to=${to}`
        );

        if (response.ok) {
            const data = await response.json();
            const rate = data.rates?.[to];

            if (typeof rate === 'number') {
                setCache(cacheKey, rate);
                return rate;
            }
        }
    } catch (error) {
        console.warn('Frankfurter API failed, trying fallback 1...', error);
    }

    try {
        // Fallback API 1: CDN based free currency API (jsdelivr + fawazahmed0)
        // Note: Date formatting differs, fallback generally gets latest or approximate date
        const fallbackDate = date === new Date().toISOString().substring(0, 10) ? 'latest' : date;
        const response2 = await fetch(
            `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${fallbackDate}/v1/currencies/${from.toLowerCase()}.json`
        );

        if (response2.ok) {
            const data2 = await response2.json();
            const rate2 = data2[from.toLowerCase()]?.[to.toLowerCase()];

            if (typeof rate2 === 'number') {
                setCache(cacheKey, rate2);
                return rate2;
            }
        }
    } catch (fallbackError) {
        console.warn('Fallback 1 API failed.', fallbackError);
    }

    try {
        // Fallback API 2: exchangerate.host (Deprecated free tier, but sometimes works as last resort)
        const response3 = await fetch(
            `https://api.exchangerate.host/${date}?base=${from}&symbols=${to}`
        );

        if (response3.ok) {
            const data3 = await response3.json();
            const rate3 = data3.rates?.[to];

            if (typeof rate3 === 'number') {
                setCache(cacheKey, rate3);
                return rate3;
            }
        }
    } catch (fallbackError2) {
        console.warn('Fallback 2 API failed.', fallbackError2);
    }

    console.error(`All exchange rate APIs failed for ${from} to ${to} on ${date}.`);
    return null;
}

/**
 * Convert amount from one currency to another using historical rate.
 * @returns { exchangeRate, convertedAmount } or null on failure
 */
export async function convertCurrency(
    amount: number,
    from: string,
    to: string,
    date: string
): Promise<{ exchangeRate: number; convertedAmount: number } | null> {
    if (from === to) {
        return { exchangeRate: 1, convertedAmount: amount };
    }

    const rate = await getExchangeRate(from, to, date);
    if (rate === null) return null;

    return {
        exchangeRate: rate,
        convertedAmount: Math.round(amount * rate * 100) / 100
    };
}
