import { LanguageCode, CategoryDefinition } from '../types';


export const DEFAULT_CATEGORY = 'Diğer';

export const CATEGORY_DEFINITIONS: CategoryDefinition[] = [
    {
        canonical: 'Gıda & Market',
        key: 'foodMarket',
        icon: '🛒',
        translations: {
            tr: 'Gıda & Market',
            en: 'Groceries & Market',
            de: 'Lebensmittel & Markt'
        },
        synonyms: [
            'gıda',
            'gida',
            'market',
            'supermarket',
            'hipermarket',
            'grocery',
            'market alışverişi',
            'market alisverisi',
            'market fişi',
            'market fatura',
            'market shopping',
            'bakkal',
            'a101',
            'bim',
            'şok',
            'sok',
            'migros',
            'carrefour',
            'macrocenter',
            'food store'
        ]
    },
    {
        canonical: 'Yeme-İçme (Dışarıda)',
        key: 'diningOut',
        icon: '🍽️',
        translations: {
            tr: 'Yeme-İçme (Dışarıda)',
            en: 'Dining & Eating Out',
            de: 'Außer-Haus-Verpflegung'
        },
        synonyms: [
            'yeme içme',
            'yeme-içme',
            'restoran',
            'restaurant',
            'lokanta',
            'kafe',
            'cafe',
            'cafeteria',
            'fast food',
            'paket servis',
            'sipariş no',
            'masa no',
            'takeaway',
            'take away',
            'take-out',
            'yemek',
            'yemeksepeti',
            'getir yemek'
        ]
    },
    {
        canonical: 'Akaryakıt & Araç İşletim',
        key: 'fuelAndVehicleOps',
        icon: '⛽',
        translations: {
            tr: 'Akaryakıt & Araç İşletim',
            en: 'Fuel & Vehicle Operations',
            de: 'Kraftstoff & Fahrzeugbetrieb'
        },
        synonyms: [
            'akaryakıt',
            'akaryakit',
            'yakıt',
            'yakit',
            'yakıt istasyonu',
            'fuel',
            'petrol',
            'gas station',
            'benzin',
            'dizel',
            'motorin',
            'lpg',
            'pompa',
            'litre',
            'otopark',
            'oto yıkama',
            'oto yikama',
            'car wash',
            'parking',
            'shell',
            'bp'
        ]
    },
    {
        canonical: 'Ulaşım & Yol',
        key: 'transportAndTransit',
        icon: '🚌',
        translations: {
            tr: 'Ulaşım & Yol',
            en: 'Transportation & Transit',
            de: 'Transport & Fahrtkosten'
        },
        synonyms: [
            'ulaşım',
            'ulasim',
            'yol',
            'taksi',
            'taxi',
            'taksimetre',
            'şehir içi ulaşım',
            'sehir ici ulasim',
            'otobüs',
            'otobus',
            'dolmuş',
            'dolmus',
            'tren',
            'metro',
            'marmaray',
            'bilet',
            'seyahat',
            'hgs',
            'ogs',
            'araç bakım',
            'muayene',
            'inspection',
            'shuttle',
            'bus ticket'
        ]
    },
    {
        canonical: 'Konaklama & Seyahat',
        key: 'lodgingAndTravel',
        icon: '🏨',
        translations: {
            tr: 'Konaklama & Seyahat',
            en: 'Lodging & Travel',
            de: 'Unterkunft & Reisen'
        },
        synonyms: [
            'konaklama',
            'otel',
            'pansiyon',
            'rezervasyon',
            'gece',
            'oda',
            'pnr',
            'check-in',
            'check in',
            'check-out',
            'check out',
            'airbnb',
            'booking',
            'booking.com',
            'tour',
            'tur',
            'tatil',
            'kiralık araç',
            'rent a car',
            'rentacar'
        ]
    },
    {
        canonical: 'Sağlık & Eczane',
        key: 'healthAndPharmacy',
        icon: '💊',
        translations: {
            tr: 'Sağlık & Eczane',
            en: 'Health & Pharmacy',
            de: 'Gesundheit & Apotheke'
        },
        synonyms: [
            'sağlık',
            'saglik',
            'eczane',
            'pharmacy',
            'ilac',
            'ilaç',
            'reçete',
            'recete',
            'muayene',
            'tahlil',
            'analiz',
            'lens',
            'optik',
            'klinik',
            'hastane',
            'medical',
            'medicine',
            'diş',
            'dentist'
        ]
    },
    {
        canonical: 'Kişisel Bakım & Kozmetik',
        key: 'personalCareAndBeauty',
        icon: '💇',
        translations: {
            tr: 'Kişisel Bakım & Kozmetik',
            en: 'Personal Care & Cosmetics',
            de: 'Körperpflege & Kosmetik'
        },
        synonyms: [
            'kişisel bakım',
            'kisisel bakim',
            'kozmetik',
            'şampuan',
            'shampoo',
            'tıraş',
            'tras',
            'kuaför',
            'kuafor',
            'berber',
            'beauty',
            'spa',
            'salon',
            'kişisel bakım ürünleri',
            'makyaj',
            'makeup',
            'cilt bakımı',
            'skincare',
            'hairdresser'
        ]
    },
    {
        canonical: 'Giyim & Aksesuar',
        key: 'clothingAndAccessories',
        icon: '👕',
        translations: {
            tr: 'Giyim & Aksesuar',
            en: 'Clothing & Accessories',
            de: 'Bekleidung & Accessoires'
        },
        synonyms: [
            'giyim',
            'kıyafet',
            'kiyafet',
            'fashion',
            'clothing',
            'apparel',
            'butik',
            'ayakkabı',
            'ayakkabi',
            'çanta',
            'canta',
            'aksesuar',
            'beden',
            'numara',
            'iade',
            'değişim',
            'değişim fişi',
            'terzi',
            'outfit'
        ]
    },
    {
        canonical: 'Elektronik & Beyaz Eşya',
        key: 'electronicsAndAppliances',
        icon: '💻',
        translations: {
            tr: 'Elektronik & Beyaz Eşya',
            en: 'Electronics & Appliances',
            de: 'Elektronik & Haushaltsgeräte'
        },
        synonyms: [
            'elektronik',
            'elektronics',
            'beyaz eşya',
            'beyaz esya',
            'telefon',
            'bilgisayar',
            'laptop',
            'tablet',
            'televizyon',
            'tv',
            'ses sistemi',
            'konsol',
            'playstation',
            'xbox',
            'seri no',
            'garanti',
            'aksesuar',
            'harddisk',
            'ssd',
            'monitor'
        ]
    },
    {
        canonical: 'Ev & Yaşam',
        key: 'homeAndLiving',
        icon: '🏠',
        translations: {
            tr: 'Ev & Yaşam',
            en: 'Home & Living',
            de: 'Haus & Wohnen'
        },
        synonyms: [
            'ev',
            'yaşam',
            'yasam',
            'kırtasiye',
            'kirtasiye',
            'temizlik',
            'deterjan',
            'evcil',
            'petshop',
            'pet shop',
            'mama',
            'kum',
            'dekorasyon',
            'mobilya',
            'furniture',
            'home',
            'household',
            'house',
            'stationery',
            'çerçeve',
            'frame',
            'bitki'
        ]
    },
    {
        canonical: 'Market Dışı Gıda',
        key: 'specialtyFood',
        icon: '🥖',
        translations: {
            tr: 'Market Dışı Gıda',
            en: 'Specialty Food Shops',
            de: 'Spezialitäten & Frischeläden'
        },
        synonyms: [
            'market dışı gıda',
            'market disi gida',
            'pastane',
            'patisserie',
            'şarküteri',
            'sarkuteri',
            'kasap',
            'butcher',
            'manav',
            'fırın',
            'firin',
            'bakery',
            'taze',
            'gram',
            'dilim',
            'su bayi',
            'süt',
            'sarap',
            'delicatessen'
        ]
    },
    {
        canonical: 'Abonelik & Dijital Hizmetler',
        key: 'subscriptionsAndDigital',
        icon: '📱',
        translations: {
            tr: 'Abonelik & Dijital Hizmetler',
            en: 'Subscriptions & Digital Services',
            de: 'Abos & Digitale Dienste'
        },
        synonyms: [
            'abonelik',
            'subscription',
            'dijital',
            'digital',
            'yenileme',
            'lisans',
            'license',
            'plan',
            'üyelik',
            'uyelik',
            'spotify',
            'netflix',
            'steam',
            'oyun aboneliği',
            'cloud',
            'bulut',
            'onedrive',
            'google drive',
            'icloud',
            'game pass'
        ]
    },
    {
        canonical: 'Eğitim & Kitap/Kırtasiye',
        key: 'educationAndStationery',
        icon: '📚',
        translations: {
            tr: 'Eğitim & Kitap/Kırtasiye',
            en: 'Education & Books/Stationery',
            de: 'Bildung & Bücher/Schreibwaren'
        },
        synonyms: [
            'eğitim',
            'egitim',
            'kurs',
            'okul',
            'ders',
            'dönem',
            'donem',
            'kitap',
            'book',
            'defter',
            'stationery',
            'kırtasiye',
            'sinav',
            'sınav',
            'etüt',
            'education',
            'özel ders',
            'online eğitim',
            'academy'
        ]
    },
    {
        canonical: 'Faturalar (Kamu/Hizmet)',
        key: 'utilitiesAndBills',
        icon: '💡',
        translations: {
            tr: 'Faturalar (Kamu/Hizmet)',
            en: 'Utilities & Service Bills',
            de: 'Versorger & Rechnungen'
        },
        synonyms: [
            'fatura',
            'utility',
            'utilities',
            'elektrik',
            'electricity',
            'su faturası',
            'su faturasi',
            'doğalgaz',
            'dogalgaz',
            'internet',
            'gsm',
            'telefon faturası',
            'aidat',
            'tv',
            'abonelik no',
            'sayaç',
            'kwh',
            'm3',
            'fatura dönem',
            'billing'
        ]
    },
    {
        canonical: 'Eğlence & Kültür',
        key: 'entertainmentAndCulture',
        icon: '🎬',
        translations: {
            tr: 'Eğlence & Kültür',
            en: 'Entertainment & Culture',
            de: 'Freizeit & Kultur'
        },
        synonyms: [
            'eğlence',
            'eglence',
            'kültür',
            'kultur',
            'sinema',
            'tiyatro',
            'konser',
            'festival',
            'etkinlik',
            'event',
            'müze',
            'muze',
            'park',
            'bilet',
            'koltuk',
            'stad',
            'maç',
            'game ticket',
            'sahne'
        ]
    },
    {
        canonical: 'Hediyeler & Bağış',
        key: 'giftsAndDonations',
        icon: '🎁',
        translations: {
            tr: 'Hediyeler & Bağış',
            en: 'Gifts & Donations',
            de: 'Geschenke & Spenden'
        },
        synonyms: [
            'hediye',
            'gift',
            'çiçek',
            'cicek',
            'bağış',
            'bagis',
            'donation',
            'vakıf',
            'vakif',
            'dernek',
            'charity',
            'kampanya',
            'kurban'
        ]
    },
    {
        canonical: 'Hobi & Spor',
        key: 'hobbyAndSports',
        icon: '🎨',
        translations: {
            tr: 'Hobi & Spor',
            en: 'Hobbies & Sports',
            de: 'Hobbys & Sport'
        },
        synonyms: [
            'hobi',
            'hobiler',
            'spor',
            'sports',
            'spor salonu',
            'gym',
            'fitness',
            'outdoor',
            'kamp',
            'oyun',
            'oyuncak',
            'model',
            'board game',
            'spor mağazası',
            'sport store',
            'sporting goods'
        ]
    },
    {
        canonical: 'Tamir, Bakım & Hizmet',
        key: 'repairsAndServices',
        icon: '🔧',
        translations: {
            tr: 'Tamir, Bakım & Hizmet',
            en: 'Repairs, Maintenance & Services',
            de: 'Reparatur & Wartung'
        },
        synonyms: [
            'tamir',
            'repair',
            'maintenance',
            'bakım',
            'bakim',
            'servis',
            'servisi',
            'teknik servis',
            'servis fişi',
            'işçilik',
            'iscilik',
            'parça',
            'parca',
            'ariza',
            'onarım',
            'usta',
            'usta hizmet',
            'service'
        ]
    },
    {
        canonical: 'Vergi & Harç & Resmî Ödemeler',
        key: 'taxesAndOfficialPayments',
        icon: '🏛️',
        translations: {
            tr: 'Vergi & Harç & Resmî Ödemeler',
            en: 'Taxes, Duties & Official Payments',
            de: 'Steuern & amtliche Zahlungen'
        },
        synonyms: [
            'vergi',
            'tax',
            'harç',
            'harc',
            'ceza',
            'fine',
            'noter',
            'belediye',
            'resmi',
            'resmî',
            'tahsilat',
            'harç bedeli',
            'edevlet',
            'e-devlet',
            'pasaport',
            'kimlik',
            'plaka',
            'trafik cezası'
        ]
    },
    {
        canonical: 'Finansal İşlemler (Fiş/Slip)',
        key: 'financialTransactions',
        icon: '💸',
        translations: {
            tr: 'Finansal İşlemler (Fiş/Slip)',
            en: 'Financial Transactions (Fees/Slips)',
            de: 'Finanzielle Vorgänge (Gebühren)'
        },
        synonyms: [
            'finansal',
            'finans',
            'finance',
            'kargo',
            'shipping',
            'komisyon',
            'commission',
            'havale',
            'eft',
            'masraf',
            'banka masrafı',
            'banka masrafi',
            'dekont',
            'banka dekontu',
            'işlem ücreti',
            'pos slip',
            'slip',
            'service fee',
            'cargo'
        ]
    },
    {
        canonical: DEFAULT_CATEGORY,
        key: 'other',
        icon: '📦',
        translations: {
            tr: 'Diğer',
            en: 'Other',
            de: 'Sonstiges'
        },
        synonyms: [
            'diğer',
            'diger',
            'other',
            'misc',
            'miscellaneous',
            'çeşitli',
            'cesitli',
            'unknown',
            'belirsiz',
            'general'
        ]
    }
];
