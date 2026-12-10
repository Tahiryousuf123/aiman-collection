/**
 * AIMAN COLLECTION — Client Application Script
 * Features:
 * - Moving Kashaf.pk Hero Section Slider
 * - Requested Bohra Categories (Heavy Rida, New Arrivals, Cotton Pret, Bags & Batwas, Vanity Pouches)
 * - Full Merchant & Sales Dashboard (Record Sold Ridas, Total Revenue, Ledger)
 * - Inventory & Product Manager (Add, Edit, Delete, Mark as Sold)
 * - Hero Slider Editor (Change titles, banners, announcement marquee)
 * - 1-Click WhatsApp Ordering (Zero Add to Cart clutter)
 */

(function () {
  'use strict';

  const defaultPhone = '923452439196';

  // MongoDB Atlas REST Engine is the Single Source of Truth across all devices
  // Legacy Firebase stubs kept as harmless no-ops to prevent stale data overwrites
  function getDb() { return null; }
  function ensureFirestore() {}

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  // IndexedDB cache (hundreds of MB quota — avoids 5MB localStorage QuotaExceededError on mobile)
  const AimanIDB = {
    _dbPromise: null,
    open() {
      if (typeof indexedDB === 'undefined') return Promise.resolve(null);
      if (this._dbPromise) return this._dbPromise;
      this._dbPromise = new Promise(resolve => {
        try {
          const req = indexedDB.open('aiman_atelier_cache_v1', 1);
          req.onupgradeneeded = () => {
            const db = req.result;
            if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
          };
          req.onsuccess = () => resolve(req.result);
          req.onerror = () => resolve(null);
        } catch (e) {
          resolve(null);
        }
      });
      return this._dbPromise;
    },
    async get(key) {
      try {
        const db = await this.open();
        if (!db) return null;
        return await new Promise(resolve => {
          const tx = db.transaction('kv', 'readonly');
          const req = tx.objectStore('kv').get(key);
          req.onsuccess = () => resolve(req.result ?? null);
          req.onerror = () => resolve(null);
        });
      } catch (e) {
        return null;
      }
    },
    async set(key, val) {
      try {
        const db = await this.open();
        if (!db) return false;
        return await new Promise(resolve => {
          const tx = db.transaction('kv', 'readwrite');
          tx.objectStore('kv').put(val, key);
          tx.oncomplete = () => resolve(true);
          tx.onerror = () => resolve(false);
        });
      } catch (e) {
        return false;
      }
    }
  };

  // Luxury Brand Placeholder SVG (Data URI - Never 404s, Zero External Requests)
  const FALLBACK_PRODUCT_IMAGE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='500' viewBox='0 0 400 500'%3E%3Crect width='400' height='500' fill='%2320080d'/%3E%3Ctext x='50%25' y='46%25' dominant-baseline='middle' text-anchor='middle' fill='%23d4af37' font-family='sans-serif' font-size='22' font-weight='700'%3EAiman Collection%3C/text%3E%3Ctext x='50%25' y='54%25' dominant-baseline='middle' text-anchor='middle' fill='%23cbd5e1' font-family='sans-serif' font-size='13' letter-spacing='0.1em'%3ELUXURY BOHRA ATELIER%3C/text%3E%3C/svg%3E";

  // Default Category Slides (7 Bohra Fashion Categories)
  const defaultCategoryCards = [
    { id: 'heavy-rida', name: '👑 Heavy Rida / Bridal', image: '', style: '' },
    { id: 'silk-rida', name: '🥻 Silk Rida', image: '', style: '' },
    { id: 'new-arrivals', name: '✨ New Arrivals', image: '', style: '' },
    { id: 'cotton-pret', name: '🌸 Cotton Pret', image: '', style: '' },
    { id: 'boski-fabric', name: '🧵 Boski Fabric', image: '', style: '' },
    { id: 'bags-batwas', name: '👜 Bags & Batwas', image: '', style: '' },
    { id: 'pouches', name: '💄 Vanity & Topi Pouches', image: '', style: '' }
  ];

  // Bundled Default Catalog for Instant 0ms Paint (All 43 Migrated Firebase Products)
  const DEFAULT_PRODUCTS = [
  {
    "id": "prod-1788690322612",
    "title": "Self  boski lavender",
    "name": "Self  boski lavender",
    "category": "boski-fabric",
    "price": 1500,
    "costPrice": 1100,
    "regularPrice": 1600,
    "discount": 6,
    "image": "images/uploads/prod-1788690322612.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": false,
    "bestSeller": true
  },
  {
    "id": "prod-1788690672181",
    "title": "Self  boski brown",
    "name": "Self  boski brown",
    "category": "boski-fabric",
    "price": 1500,
    "costPrice": 1100,
    "regularPrice": 1600,
    "discount": 6,
    "image": "images/uploads/prod-1788690672181.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": false,
    "bestSeller": true
  },
  {
    "id": "prod-1788691110455",
    "title": "Self  boski blue",
    "name": "Self  boski blue",
    "category": "boski-fabric",
    "price": 1500,
    "costPrice": 1100,
    "regularPrice": 1600,
    "discount": 6,
    "image": "images/uploads/prod-1788691110455.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": false,
    "bestSeller": true
  },
  {
    "id": "prod-1788691452220",
    "title": "Self print orange",
    "name": "Self print orange",
    "category": "boski-fabric",
    "price": 1400,
    "costPrice": 900,
    "regularPrice": 1500,
    "discount": 7,
    "image": "images/uploads/prod-1788691452220.jpg",
    "imageStyle": "",
    "stockStatus": "in-stock",
    "isNew": false,
    "isSale": false,
    "bestSeller": true
  },
  {
    "id": "prod-1789668558442",
    "title": "Flower print blue$s.pink",
    "name": "Flower print blue$s.pink",
    "category": "cotton-pret",
    "price": 2400,
    "costPrice": 1800,
    "regularPrice": 2500,
    "discount": 4,
    "image": "images/uploads/prod-1789668558442.jpg",
    "imageStyle": "",
    "stockStatus": "in-stock",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789668899806",
    "title": "Pink flower pennal",
    "name": "Pink flower pennal",
    "category": "cotton-pret",
    "price": 2000,
    "costPrice": 0,
    "regularPrice": 2100,
    "discount": 5,
    "image": "images/uploads/prod-1789668899806.jpg",
    "imageStyle": "",
    "stockStatus": "in-stock",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789669192427",
    "title": "Badge aplic flower",
    "name": "Badge aplic flower",
    "category": "boski-fabric",
    "price": 2200,
    "costPrice": 1700,
    "regularPrice": 2300,
    "discount": 4,
    "image": "images/uploads/prod-1789669192427.jpg",
    "imageStyle": "",
    "stockStatus": "in-stock",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789669454914",
    "title": "D.brown penal wth lace pipin",
    "name": "D.brown penal wth lace pipin",
    "category": "boski-fabric",
    "price": 2000,
    "costPrice": 1500,
    "regularPrice": 2150,
    "discount": 7,
    "image": "images/uploads/prod-1789669454914.jpg",
    "imageStyle": "",
    "stockStatus": "in-stock",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789669846466",
    "title": "Yellow cutdana work wth spring leave",
    "name": "Yellow cutdana work wth spring leave",
    "category": "new-arrivals",
    "price": 6550,
    "costPrice": 0,
    "regularPrice": 6700,
    "discount": 2,
    "image": "images/uploads/prod-1789669846466.jpg",
    "imageStyle": "",
    "stockStatus": "in-stock",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789670339426",
    "title": "Brown penal rida",
    "name": "Brown penal rida",
    "category": "boski-fabric",
    "price": 1500,
    "costPrice": 1000,
    "regularPrice": 1600,
    "discount": 6,
    "image": "images/uploads/prod-1789670339426.jpg",
    "imageStyle": "",
    "stockStatus": "in-stock",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789670577092",
    "title": "Plum penal",
    "name": "Plum penal",
    "category": "boski-fabric",
    "price": 1500,
    "costPrice": 1100,
    "regularPrice": 1600,
    "discount": 6,
    "image": "images/uploads/prod-1789670577092.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789671210212",
    "title": "Silver green moti work wth penal",
    "name": "Silver green moti work wth penal",
    "category": "new-arrivals",
    "price": 4700,
    "costPrice": 3050,
    "regularPrice": 4800,
    "discount": 2,
    "image": "images/uploads/prod-1789671210212.jpg",
    "imageStyle": "",
    "stockStatus": "in-stock",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789671513915",
    "title": "Order work (badg) mehroon penal boski",
    "name": "Order work (badg) mehroon penal boski",
    "category": "boski-fabric",
    "price": 1500,
    "costPrice": 1100,
    "regularPrice": 1600,
    "discount": 6,
    "image": "images/uploads/prod-1789671513915.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789671910740",
    "title": "Customize rida zardozi work",
    "name": "Customize rida zardozi work",
    "category": "silk-rida",
    "price": 6500,
    "costPrice": 4000,
    "regularPrice": 6600,
    "discount": 2,
    "image": "images/uploads/prod-1789671910740.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789672262668",
    "title": "Ambossed scolups",
    "name": "Ambossed scolups",
    "category": "silk-rida",
    "price": 3000,
    "costPrice": 0,
    "regularPrice": 3100,
    "discount": 3,
    "image": "images/uploads/prod-1789672262668.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789672598392",
    "title": "Golden brown cutdana work",
    "name": "Golden brown cutdana work",
    "category": "heavy-rida",
    "price": 6500,
    "costPrice": 0,
    "regularPrice": 6600,
    "discount": 2,
    "image": "images/uploads/prod-1789672598392.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789673303392",
    "title": "Golden cora work wth seqins lace",
    "name": "Golden cora work wth seqins lace",
    "category": "silk-rida",
    "price": 4800,
    "costPrice": 3500,
    "regularPrice": 5000,
    "discount": 4,
    "image": "images/uploads/prod-1789673303392.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789673776489",
    "title": "Order work grey rida red penal",
    "name": "Order work grey rida red penal",
    "category": "cotton-pret",
    "price": 2300,
    "costPrice": 1800,
    "regularPrice": 2500,
    "discount": 8,
    "image": "images/uploads/prod-1789673776489.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789674155691",
    "title": "Order work green yellow penal",
    "name": "Order work green yellow penal",
    "category": "cotton-pret",
    "price": 2100,
    "costPrice": 1500,
    "regularPrice": 2200,
    "discount": 5,
    "image": "images/uploads/prod-1789674155691.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789674575948",
    "title": "Order work multi flower cotton",
    "name": "Order work multi flower cotton",
    "category": "cotton-pret",
    "price": 2100,
    "costPrice": 1700,
    "regularPrice": 2500,
    "discount": 16,
    "image": "images/uploads/prod-1789674575948.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789675066973",
    "title": "Green rida moti work wth tissue flower",
    "name": "Green rida moti work wth tissue flower",
    "category": "new-arrivals",
    "price": 6500,
    "costPrice": 4700,
    "regularPrice": 7000,
    "discount": 7,
    "image": "images/uploads/prod-1789675066973.jpg",
    "imageStyle": "",
    "stockStatus": "in-stock",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789675418285",
    "title": "Dimond stone punching work",
    "name": "Dimond stone punching work",
    "category": "silk-rida",
    "price": 4000,
    "costPrice": 2700,
    "regularPrice": 4500,
    "discount": 11,
    "image": "images/uploads/prod-1789675418285.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789675811670",
    "title": "Self boski c.green wth black seqins penal",
    "name": "Self boski c.green wth black seqins penal",
    "category": "boski-fabric",
    "price": 1800,
    "costPrice": 1300,
    "regularPrice": 2000,
    "discount": 10,
    "image": "images/uploads/prod-1789675811670.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789741641255",
    "title": "Lavendor stylish traingle wth pipin",
    "name": "Lavendor stylish traingle wth pipin",
    "category": "boski-fabric",
    "price": 2400,
    "costPrice": 1700,
    "regularPrice": 2500,
    "discount": 4,
    "image": "images/uploads/prod-1789741641255.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789741807389",
    "title": "C.green self boksi wth penal",
    "name": "C.green self boksi wth penal",
    "category": "boski-fabric",
    "price": 1700,
    "costPrice": 1100,
    "regularPrice": 1800,
    "discount": 6,
    "image": "images/uploads/prod-1789741807389.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789751541672",
    "title": "Marjanda pearl work",
    "name": "Marjanda pearl work",
    "category": "boski-fabric",
    "price": 3200,
    "costPrice": 2400,
    "regularPrice": 3300,
    "discount": 3,
    "image": "images/uploads/prod-1789751541672.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789752132791",
    "title": "Grey boski",
    "name": "Grey boski",
    "category": "boski-fabric",
    "price": 1500,
    "costPrice": 1100,
    "regularPrice": 1600,
    "discount": 6,
    "image": "images/uploads/prod-1789752132791.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789752687667",
    "title": "Black$white",
    "name": "Black$white",
    "category": "cotton-pret",
    "price": 2300,
    "costPrice": 1800,
    "regularPrice": 2500,
    "discount": 8,
    "image": "images/uploads/prod-1789752687667.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789760177551",
    "title": "Mehroon cutdana work wth lace",
    "name": "Mehroon cutdana work wth lace",
    "category": "new-arrivals",
    "price": 6700,
    "costPrice": 5000,
    "regularPrice": 7000,
    "discount": 4,
    "image": "images/uploads/prod-1789760177551.jpg",
    "imageStyle": "",
    "stockStatus": "in-stock",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789873186703",
    "title": "White penal lace",
    "name": "White penal lace",
    "category": "boski-fabric",
    "price": 2400,
    "costPrice": 1700,
    "regularPrice": 2500,
    "discount": 4,
    "image": "images/uploads/prod-1789873186703.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789921842140",
    "title": "Plum blue penal lace",
    "name": "Plum blue penal lace",
    "category": "boski-fabric",
    "price": 1500,
    "costPrice": 1000,
    "regularPrice": 1600,
    "discount": 6,
    "image": "images/uploads/prod-1789921842140.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789922447027",
    "title": "Brown yellow penal lace",
    "name": "Brown yellow penal lace",
    "category": "boski-fabric",
    "price": 2250,
    "costPrice": 1500,
    "regularPrice": 2350,
    "discount": 4,
    "image": "images/uploads/prod-1789922447027.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789922992224",
    "title": "Green printed wth gpo lace",
    "name": "Green printed wth gpo lace",
    "category": "cotton-pret",
    "price": 2250,
    "costPrice": 1500,
    "regularPrice": 2300,
    "discount": 2,
    "image": "images/uploads/prod-1789922992224.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789923367597",
    "title": "Green frill rida",
    "name": "Green frill rida",
    "category": "boski-fabric",
    "price": 2700,
    "costPrice": 1500,
    "regularPrice": 3000,
    "discount": 10,
    "image": "images/uploads/prod-1789923367597.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789923772710",
    "title": "Zardozi work wth lace",
    "name": "Zardozi work wth lace",
    "category": "heavy-rida",
    "price": 6500,
    "costPrice": 4800,
    "regularPrice": 7000,
    "discount": 7,
    "image": "images/uploads/prod-1789923772710.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789924122763",
    "title": "Silk silver blue wth lace",
    "name": "Silk silver blue wth lace",
    "category": "silk-rida",
    "price": 2500,
    "costPrice": 1800,
    "regularPrice": 2600,
    "discount": 4,
    "image": "images/uploads/prod-1789924122763.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789924543086",
    "title": "Green azadi",
    "name": "Green azadi",
    "category": "boski-fabric",
    "price": 2000,
    "costPrice": 1400,
    "regularPrice": 2050,
    "discount": 2,
    "image": "images/uploads/prod-1789924543086.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789924793271",
    "title": "Blue boski",
    "name": "Blue boski",
    "category": "boski-fabric",
    "price": 1500,
    "costPrice": 1000,
    "regularPrice": 1600,
    "discount": 6,
    "image": "images/uploads/prod-1789924793271.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789924968365",
    "title": "Stylish frill boski",
    "name": "Stylish frill boski",
    "category": "boski-fabric",
    "price": 2600,
    "costPrice": 1700,
    "regularPrice": 2650,
    "discount": 2,
    "image": "images/uploads/prod-1789924968365.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789925280815",
    "title": "Blue stylish penal",
    "name": "Blue stylish penal",
    "category": "cotton-pret",
    "price": 2000,
    "costPrice": 1900,
    "regularPrice": 2050,
    "discount": 2,
    "image": "images/uploads/prod-1789925280815.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789925594342",
    "title": "Mehendi green wth iron sticker",
    "name": "Mehendi green wth iron sticker",
    "category": "boski-fabric",
    "price": 2000,
    "costPrice": 1500,
    "regularPrice": 2100,
    "discount": 5,
    "image": "images/uploads/prod-1789925594342.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789925831458",
    "title": "Blue chex",
    "name": "Blue chex",
    "category": "cotton-pret",
    "price": 2000,
    "costPrice": 1500,
    "regularPrice": 2050,
    "discount": 2,
    "image": "images/uploads/prod-1789925831458.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  },
  {
    "id": "prod-1789926072117",
    "title": "Grey boski wth bag",
    "name": "Grey boski wth bag",
    "category": "boski-fabric",
    "price": 3300,
    "costPrice": 2500,
    "regularPrice": 3300,
    "discount": 0,
    "image": "images/uploads/prod-1789926072117.jpg",
    "imageStyle": "",
    "stockStatus": "sold-out",
    "isNew": true,
    "isSale": true,
    "bestSeller": false
  }
];


  const knownImageMap = {
    'prod-1788691956929': 'images/uploads/ambossed_fabric.jpg',
    'prod-1788691452220': 'images/uploads/self_print_orange.jpg',
    'prod-1788691110455': 'images/uploads/self_boski_blue.jpg',
    'prod-1788690672181': 'images/uploads/self_boski_brown.jpg',
    'prod-1788690322612': 'images/uploads/self_boski_lavender.jpg'
  };

  function safeSetLocalStorage(key, val) {
    try {
      const json = JSON.stringify(val);
      if (json.length < 1800000) {
        localStorage.setItem(key, json);
      }
    } catch (e) {
      // Ignore quota exceeded; IndexedDB holds full catalog
    }
  }

  // Instant State: Cached or Bundled Default (Zero Wait for Network)
  const CACHE_KEY_VERSION = 'aiman_v17_edge_lite';
  let hasSyncProductsCache = false;
  let products = (function () {
    try {
      const v = localStorage.getItem('aiman_cache_ver');
      if (v !== CACHE_KEY_VERSION) {
        localStorage.removeItem('aiman_products');
        localStorage.removeItem('aiman_hero_settings');
        localStorage.removeItem('aiman_category_cards');
        localStorage.removeItem('aiman_sync_meta');
        localStorage.setItem('aiman_cache_ver', CACHE_KEY_VERSION);
        return DEFAULT_PRODUCTS;
      }
      const stored = JSON.parse(localStorage.getItem('aiman_products'));
      if (Array.isArray(stored) && stored.length > 0) {
        hasSyncProductsCache = true;
        return stored.map(p => {
          let img = p.image || '';
          if ((!img || img.startsWith('data:image')) && knownImageMap[p.id]) {
            img = knownImageMap[p.id];
          } else if (img.startsWith('images/') && !img.startsWith('images/uploads')) {
            img = '';
          }
          return { ...p, image: img };
        });
      }
    } catch (e) {}
    return DEFAULT_PRODUCTS;
  })();
  let salesLedger = (function () {
    try { return JSON.parse(localStorage.getItem('aiman_sales')) || []; } catch (e) { return []; }
  })();
  let expensesList = [];
  let ordersList = [];
  let reviewsList = [];
  let stitchingList = [];
  let heroSettings = (function () {
    try { return JSON.parse(localStorage.getItem('aiman_hero_settings')) || null; } catch (e) { return null; }
  })();
  let categoryCards = (function () {
    try {
      const stored = JSON.parse(localStorage.getItem('aiman_category_cards'));
      if (Array.isArray(stored) && stored.length > 0) {
        return stored.map(c => ({
          ...c,
          image: (c.image && c.image.startsWith('images/') && !c.image.startsWith('images/uploads')) ? '' : (c.image || '')
        }));
      }
    } catch (e) {}
    return defaultCategoryCards;
  })();
  let cartItems = (function () {
    try { return JSON.parse(localStorage.getItem('aiman_cart')) || []; } catch (e) { return []; }
  })();
  let productReviews = (function () {
    try { return JSON.parse(localStorage.getItem('aiman_reviews')) || {}; } catch (e) { return {}; }
  })();

  // High-performance adaptive Canvas Image Compressor (keeps payloads lean for mobile & Vercel 4.5MB limit)
  function compressImageWithInfo(file, maxWidth = 850, initialQuality = 0.78, targetMaxKb = 135) {
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith('image/')) {
        return reject(new Error('Invalid image file selected'));
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Failed to read image file'));
      reader.onload = function (e) {
        const img = new Image();
        img.onerror = () => reject(new Error('Failed to decode image'));
        img.onload = function () {
          let width = img.naturalWidth || img.width;
          let height = img.naturalHeight || img.height;
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');

          const encode = (w, h, q) => {
            canvas.width = w;
            canvas.height = h;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, w, h);
            ctx.drawImage(img, 0, 0, w, h);
            return canvas.toDataURL('image/jpeg', q);
          };

          let quality = initialQuality;
          let dataUrl = encode(width, height, quality);
          let sizeKb = Math.round((dataUrl.length * 0.75) / 1024);

          while (sizeKb > targetMaxKb && quality > 0.42) {
            quality = Number((quality - 0.1).toFixed(2));
            dataUrl = encode(width, height, quality);
            sizeKb = Math.round((dataUrl.length * 0.75) / 1024);
          }

          if (sizeKb > targetMaxKb && width > 560) {
            const scale = 560 / width;
            dataUrl = encode(560, Math.round(height * scale), 0.55);
            sizeKb = Math.round((dataUrl.length * 0.75) / 1024);
          }

          resolve({ dataUrl, sizeKb });
        };
        img.src = e.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function compressImageFile(file, maxWidth = 850, quality = 0.78, targetMaxKb = 135) {
    const res = await compressImageWithInfo(file, maxWidth, quality, targetMaxKb);
    return res.dataUrl;
  }

  // Upload image to Node.js backend storage (images/uploads) with Base64 fallback
  async function uploadImageToServer(base64Data, filename) {
    if (!base64Data || !base64Data.startsWith('data:image')) return base64Data;
    try {
      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ image: base64Data, filename: filename || 'upload' })
      });
      if (res.ok) {
        const json = await res.json();
        if (json && json.success && json.url) {
          return json.url;
        }
      }
    } catch (e) {
      console.warn('Server upload fallback:', e.message);
    }
    return base64Data;
  }

  function updateCategoryCardPreview(idx, imgUrl) {
    const wrap = document.getElementById(`catCardPreviewWrap_${idx}`);
    if (!wrap) return;
    if (imgUrl) {
      wrap.innerHTML = `<img id="catCardPreview_${idx}" src="${escapeHtml(imgUrl)}" style="width:100%; height:100%; object-fit:cover;">`;
    } else {
      const cards = (categoryCards && categoryCards.length > 0) ? categoryCards : defaultCategoryCards;
      const c = cards[idx] || defaultCategoryCards[idx];
      const icon = c && c.name ? c.name.split(' ')[0] : '🌸';
      wrap.innerHTML = `<div id="catCardPreview_${idx}" style="width:100%; height:100%; display:flex; align-items:center; justify-content:center; color:#d4af37; font-size:1.5rem;">${icon}</div>`;
    }
  }

  // Universal Category Normalizer for MongoDB Atlas Sync across all devices
  function normalizeCategory(cat) {
    if (!cat) return 'heavy-rida';
    const c = String(cat).toLowerCase().trim();
    if (c === 'ridas' || c === 'rida' || c === 'bridal' || c.includes('heavy') || c.includes('bridal')) return 'heavy-rida';
    if (c.includes('silk')) return 'silk-rida';
    if (c.includes('arrival') || c.includes('new')) return 'new-arrivals';
    if (c.includes('pret') || c.includes('cotton') || c === 'dresses') return 'cotton-pret';
    if (c.includes('boski') || c.includes('fabric')) return 'boski-fabric';
    if (c.includes('bag') || c.includes('batwa')) return 'bags-batwas';
    if (c.includes('pouch') || c.includes('vanity') || c.includes('topi')) return 'pouches';
    return 'heavy-rida';
  }

  let currentCategory = 'all';
  let currentSort = 'featured';
  let searchQuery = '';

  // PDP State
  let currentPdpProduct = null;
  let currentPdpQty = 1;
  let currentPdpGalleryImages = [];
  let currentPdpImageIndex = 0;

  function updateHeaderCartBadge() {
    const countEl = document.getElementById('headerCartCount');
    const drawerCountEl = document.getElementById('cartDrawerItemCount');
    const totalQty = cartItems.reduce((sum, item) => sum + (Number(item.qty) || 1), 0);
    if (countEl) countEl.textContent = totalQty;
    if (drawerCountEl) drawerCountEl.textContent = totalQty;
  }

  function buildProductGallery(p) {
    if (!p) return [];
    const imgs = [];
    if (p.image) imgs.push(p.image);

    // Check if product has custom uploaded extra gallery pictures
    if (Array.isArray(p.gallery) && p.gallery.length > 0) {
      p.gallery.forEach(g => {
        if (g && typeof g === 'string' && g.trim() && !imgs.includes(g.trim())) {
          imgs.push(g.trim());
        }
      });
    } else if (Array.isArray(p.images) && p.images.length > 1) {
      p.images.slice(1).forEach(g => {
        if (g && typeof g === 'string' && g.trim() && !imgs.includes(g.trim())) {
          imgs.push(g.trim());
        }
      });
    }

    return imgs;
  }

  function getProductReviews(pId) {
    if (productReviews[pId] && Array.isArray(productReviews[pId])) {
      return productReviews[pId];
    }
    return [];
  }

  function getRelatedProducts(currentId, category) {
    let sameCat = products.filter(x => String(x.id) !== String(currentId) && x.category === category);
    if (sameCat.length < 4) {
      const others = products.filter(x => String(x.id) !== String(currentId) && x.category !== category);
      sameCat = sameCat.concat(others);
    }
    return sameCat.slice(0, 4);
  }

  // Pure Boutique Fashion Hero Banners (No Mock Images)
  const defaultBannerSlides = [
    {
      id: 'slide-1',
      title: 'Royal Dawoodi Bohra Libas Atelier',
      desktopImg: '',
      mobileImg: '',
      category: 'all'
    }
  ];

  // Slider State
  let currentSlideIndex = 0;
  let slideInterval = null;

  function getActiveBannerSlides() {
    if (heroSettings && Array.isArray(heroSettings.bannerSlides) && heroSettings.bannerSlides.length > 0) {
      // Cleanse out old mock images
      return heroSettings.bannerSlides.map(s => ({
        ...s,
        desktopImg: (s.desktopImg && s.desktopImg.startsWith('images/') && !s.desktopImg.startsWith('images/uploads')) ? '' : (s.desktopImg || ''),
        mobileImg: (s.mobileImg && s.mobileImg.startsWith('images/') && !s.mobileImg.startsWith('images/uploads')) ? '' : (s.mobileImg || '')
      }));
    }
    return defaultBannerSlides;
  }

  /* --------------------------------------------------------------------------
     1. HERO SLIDER AUTO-MOVING CAROUSEL (KASHAF STYLE)
     -------------------------------------------------------------------------- */
  function renderHeroSlider() {
    const track = document.getElementById('heroSliderTrack');
    const dotsContainer = document.getElementById('heroSliderDots');
    if (!track) return;

    const slides = getActiveBannerSlides();

    if (!slides || slides.length === 0) {
      track.innerHTML = `
        <div class="hero-slide-item active" style="background: radial-gradient(circle at 50% 50%, #2a080d 0%, #150305 100%); display:flex; align-items:center; justify-content:center; text-align:center; padding:40px 20px; min-height:320px;">
          <div style="max-width:750px; color:#fff;">
            <div style="font-size:0.85rem; letter-spacing:0.25em; text-transform:uppercase; color:#d4af37; margin-bottom:12px; font-weight:700;">👑 Dawoodi Bohra Haute Couture Atelier</div>
            <h1 style="font-family:'Cormorant Garamond',serif; font-size:clamp(1.8rem, 4vw, 3rem); font-weight:700; line-height:1.2; margin-bottom:14px; color:#fff;">Aiman Collection Atelier</h1>
            <p style="color:#e2e8f0; font-size:0.95rem; margin-bottom:20px;">Handcrafted Dawoodi Bohra Bridal Ridas, Luxury Pret &amp; Matching Ensembles</p>
            <a href="#catalog" class="admin-btn" style="background:#d4af37; color:#1e1b18; font-weight:700; padding:10px 24px; border-radius:4px; display:inline-block; text-decoration:none;">View Collection ↗</a>
          </div>
        </div>
      `;
      if (dotsContainer) dotsContainer.innerHTML = '';
      return;
    }

    track.innerHTML = slides.map((s, idx) => {
      const cat = s.category || 'all';
      const desktop = s.desktopImg || s.img || '';
      const mobile = s.mobileImg || desktop;
      const isActive = idx === currentSlideIndex;

      if (desktop) {
        return `
          <a href="#catalog" class="hero-slide-item ${isActive ? 'active' : ''}" onclick="window.AimanStore.filterCategory('${cat}'); return true;" title="${s.title || 'Aiman Collection'}">
            <picture>
              ${mobile && mobile !== desktop ? `<source media="(max-width: 768px)" srcset="${mobile}">` : ''}
              <img src="${desktop}" alt="${s.title || 'Aiman Collection'}" class="hero-slide-img" loading="${idx === 0 ? 'eager' : 'lazy'}">
            </picture>
          </a>
        `;
      } else {
        return `
          <div class="hero-slide-item ${isActive ? 'active' : ''}" style="background: radial-gradient(circle at 50% 50%, #2a080d 0%, #150305 100%); display:flex; align-items:center; justify-content:center; text-align:center; padding:40px 20px; min-height:320px;">
            <div style="max-width:750px; color:#fff;">
              <div style="font-size:0.85rem; letter-spacing:0.25em; text-transform:uppercase; color:#d4af37; margin-bottom:12px; font-weight:700;">👑 Dawoodi Bohra Haute Couture Atelier</div>
              <h1 style="font-family:'Cormorant Garamond',serif; font-size:clamp(1.8rem, 4vw, 3rem); font-weight:700; line-height:1.2; margin-bottom:14px; color:#fff;">${s.title || 'Aiman Collection Atelier'}</h1>
              <p style="color:#e2e8f0; font-size:0.95rem; margin-bottom:20px;">Handcrafted Dawoodi Bohra Bridal Ridas, Luxury Pret &amp; Matching Ensembles</p>
              <a href="#catalog" class="admin-btn" style="background:#d4af37; color:#1e1b18; font-weight:700; padding:10px 24px; border-radius:4px; display:inline-block; text-decoration:none;">View Collection ↗</a>
            </div>
          </div>
        `;
      }
    }).join('');

    if (dotsContainer) {
      dotsContainer.innerHTML = slides.length > 1 ? slides.map((_, idx) => `
        <span class="hero-dot ${idx === currentSlideIndex ? 'active' : ''}" onclick="window.AimanStore.goToSlide(${idx})"></span>
      `).join('') : '';
    }

    updateSliderDisplay();
  }

  function startHeroSlider() {
    stopHeroSlider();
    const slides = getActiveBannerSlides();
    if (slides.length <= 1) return;
    slideInterval = setInterval(() => {
      window.AimanStore.nextSlide();
    }, 4800);
  }

  function stopHeroSlider() {
    if (slideInterval) {
      clearInterval(slideInterval);
      slideInterval = null;
    }
  }

  function updateSliderDisplay() {
    const track = document.getElementById('heroSliderTrack');
    if (!track) return;
    const slides = getActiveBannerSlides();
    if (currentSlideIndex >= slides.length) currentSlideIndex = 0;
    track.style.transform = `translateX(-${currentSlideIndex * 100}%)`;

    const dots = document.querySelectorAll('#heroSliderDots .hero-dot, #heroSliderDots .slider-dot');
    dots.forEach((dot, idx) => {
      dot.classList.toggle('active', idx === currentSlideIndex);
    });

    const slideElements = document.querySelectorAll('.hero-slide, .hero-slide-item');
    slideElements.forEach((el, idx) => {
      el.classList.toggle('active', idx === currentSlideIndex);
    });
  }

  /* --------------------------------------------------------------------------
     2. CATALOG PRODUCTS RENDERING
     -------------------------------------------------------------------------- */
  function renderProducts() {
    const container = document.getElementById('productGridContainer');
    if (!container) return;

    let filtered = products.filter(p => {
      const matchCat = currentCategory === 'all' || p.category === currentCategory;
      const matchSearch = searchQuery === '' || (p.title || p.name || '').toLowerCase().includes(searchQuery.toLowerCase());
      return matchCat && matchSearch;
    });

    if (currentSort === 'price-asc') {
      filtered.sort((a, b) => a.price - b.price);
    } else if (currentSort === 'price-desc') {
      filtered.sort((a, b) => b.price - a.price);
    } else if (currentSort === 'best-selling') {
      filtered.sort((a, b) => (b.bestSeller ? 1 : 0) - (a.bestSeller ? 1 : 0));
    } else if (currentSort === 'date') {
      filtered.sort((a, b) => (b.isNew ? 1 : 0) - (a.isNew ? 1 : 0));
    }

    const countLabel = document.getElementById('productCountLabel');
    if (countLabel) {
      countLabel.textContent = `Showing ${filtered.length} Ensembles`;
    }

    if (filtered.length === 0) {
      container.innerHTML = `
        <li style="grid-column: 1 / -1; text-align: center; padding: 60px 20px; color: #777;">
          <i class="fas fa-box-open" style="font-size: 2.5rem; margin-bottom: 15px; color: #ccc;"></i>
          <h3 style="font-size: 1.3rem; margin-bottom: 8px;">No items found in this category</h3>
          <p style="font-size: 0.9rem;">Select another category or view all products.</p>
        </li>
      `;
      return;
    }

    container.innerHTML = filtered.map(p => {
      const title = p.title || p.name || 'Bohra Libas Ensemble';
      const status = p.stockStatus || 'in-stock';
      let statusBadgeHtml = '';
      let waClass = '';
      let btnText = 'Order on WhatsApp';
      let waMsg = `✨ *Assalam-o-Alaikum Aiman Collection!* ✨\n\nI want to order:\n👑 *Product:* ${title}\n💰 *Price:* Rs. ${p.price.toLocaleString()}\n\nPlease confirm availability, size naap, and delivery timeline.`;

      if (status === 'sold-out') {
        statusBadgeHtml = `<span class="stock-badge stock-badge-soldout"><i class="fas fa-circle-xmark"></i> Sold Out</span>`;
        waClass = 'wa-soldout';
        btnText = 'Sold Out • Inquire Restock';
        waMsg = `✨ *Assalam-o-Alaikum Aiman Collection!* ✨\n\nI saw that *${title}* is currently Sold Out. Could you please inform me when this design will be restocked, or if a similar piece can be tailored?`;
      } else if (status === 'booked') {
        statusBadgeHtml = `<span class="stock-badge stock-badge-booked"><i class="fas fa-clock"></i> Booked</span>`;
        waClass = 'wa-booked';
        btnText = 'Booked • Custom Naap Order';
        waMsg = `✨ *Assalam-o-Alaikum Aiman Collection!* ✨\n\nI saw that *${title}* is Booked. I would love to place a custom stitching naap order for this design (Rs. ${p.price.toLocaleString()}).`;
      } else {
        statusBadgeHtml = `<span class="stock-badge stock-badge-instock"><i class="fas fa-circle-check"></i> In Stock</span>`;
        waClass = '';
        btnText = 'Order on WhatsApp';
      }

      const waLink = `https://wa.me/${defaultPhone}?text=${encodeURIComponent(waMsg)}`;

      return `
        <li class="product-card">
          <div class="product-img-box">
            ${p.discount > 0 ? `<span class="kashaf-sale-badge">-${p.discount}%</span>` : ''}
            <div class="product-stock-badge">${statusBadgeHtml}</div>
            <a href="javascript:void(0)" onclick="window.AimanStore.openProductPage('${p.id}')">
              <img src="${p.image || FALLBACK_PRODUCT_IMAGE}" onerror="this.onerror=null; this.src=FALLBACK_PRODUCT_IMAGE;" style="${p.imageStyle || ''}" alt="${title}" loading="lazy" decoding="async">
            </a>
            <button type="button" class="product-quick-view-btn" onclick="window.AimanStore.openProductPage('${p.id}')">
              <i class="fas fa-eye"></i> View Details
            </button>
          </div>
          <div class="product-details">
            <h3 class="product-title">
              <a href="javascript:void(0)" onclick="window.AimanStore.openProductPage('${p.id}')">
                ${title}
              </a>
            </h3>
            <div class="product-price-row">
              <span class="price-current">Rs. ${p.price.toLocaleString()}</span>
              ${p.regularPrice ? `<span class="price-regular-strike">Rs. ${p.regularPrice.toLocaleString()}</span>` : ''}
            </div>
            <!-- Direct 1-Click WhatsApp Order Button with Dynamic Status -->
            <a href="${waLink}" target="_blank" rel="noopener noreferrer" class="product-wa-order-link ${waClass}" title="${btnText}">
              <i class="fab fa-whatsapp"></i> ${btnText}
            </a>
          </div>
        </li>
      `;
    }).join('');
  }

  /* --------------------------------------------------------------------------
     3 & 4. ADMIN RENDER DELEGATORS (Implemented cleanly in admin.js)
     -------------------------------------------------------------------------- */
  function updateSalesDashboard() {
    if (window.AimanStore && typeof window.AimanStore.updateSalesDashboard === 'function') {
      window.AimanStore.updateSalesDashboard();
    }
  }

  function renderAdminProducts() {
    if (window.AimanStore && typeof window.AimanStore.renderAdminProducts === 'function') {
      window.AimanStore.renderAdminProducts();
    }
  }

  function renderAdminHeroSlides() {
    if (window.AimanStore && typeof window.AimanStore.renderAdminHeroSlides === 'function') {
      window.AimanStore.renderAdminHeroSlides();
    }
  }

  function renderAdminCategoryCards() {
    if (window.AimanStore && typeof window.AimanStore.renderAdminCategoryCards === 'function') {
      window.AimanStore.renderAdminCategoryCards();
    }
  }

  /* --------------------------------------------------------------------------
     5. LOAD HERO SLIDER & MARQUEE ANNOUNCEMENT SETTINGS
     -------------------------------------------------------------------------- */
  function applyHeroSettings() {
    if (!heroSettings) {
      renderHeroSlider();
      return;
    }

    if (heroSettings.announcement) {
      const marquee = document.getElementById('marqueeTrack');
      if (marquee) {
        marquee.innerHTML = `<div class="marquee-item">${escapeHtml(heroSettings.announcement)}</div>`.repeat(5);
      }
      const annInput = document.getElementById('announcementTextInput');
      if (annInput && document.activeElement !== annInput) {
        annInput.value = heroSettings.announcement;
      }
      const annBadge = document.getElementById('announcementLiveBadge');
      if (annBadge) annBadge.textContent = heroSettings.announcement;
    }

    renderHeroSlider();
  }

  /* --------------------------------------------------------------------------
     5c. CATEGORY MARQUEE SLIDES (Storefront)
     -------------------------------------------------------------------------- */
  function renderCategoryCards() {
    const track = document.getElementById('categoryMarqueeTrack');
    if (!track) return;

    const cards = (categoryCards && categoryCards.length > 0) ? categoryCards : defaultCategoryCards;

    const generateCardsHtml = (setNum) => cards.map(c => `
      <div class="kashaf-cat-card" onclick="window.AimanStore.filterCategory('${escapeHtml(c.id)}')">
        ${c.image ? `
          <img src="${escapeHtml(c.image)}" style="${c.style || ''}" alt="${escapeHtml(c.name)}" loading="${setNum === 1 ? 'eager' : 'lazy'}">
        ` : `
          <div style="width:100%; height:100%; background: linear-gradient(145deg, #2a0b12, #140508); display:flex; flex-direction:column; align-items:center; justify-content:center; color:#d4af37; padding:10px; text-align:center;">
            <span style="font-size:2rem; margin-bottom:6px;">${c.name.split(' ')[0]}</span>
            <span style="font-size:0.75rem; font-weight:600; text-transform:uppercase; letter-spacing:0.08em; color:#f1f5f9;">${escapeHtml(c.name.replace(c.name.split(' ')[0], '').trim())}</span>
          </div>
        `}
        <div class="kashaf-cat-overlay">
          <span class="kashaf-cat-name">${escapeHtml(c.name)}</span>
          <span class="kashaf-cat-arrow">↗</span>
        </div>
      </div>
    `).join('');

    track.innerHTML = generateCardsHtml(1) + generateCardsHtml(2);
  }

  /* --------------------------------------------------------------------------
     WINDOW.AIMANSTORE PUBLIC API
     -------------------------------------------------------------------------- */
  window.AimanStore = {
    // Category Carousel Scroll Navigation
    scrollCatTrack: function (direction) {
      const track = document.getElementById('categoryMarqueeTrack');
      const container = document.getElementById('categoryMarqueeContainer');
      if (!container) return;
      const amount = direction === 'left' ? -320 : 320;
      container.scrollBy({ left: amount, behavior: 'smooth' });
    },

    // Category Filtering
    filterCategory: function (cat) {
      currentCategory = cat;
      const navLinks = document.querySelectorAll('#headerNavMenu li');
      navLinks.forEach(li => li.classList.remove('active'));

      const catMap = {
        'all': 'All Products',
        'heavy-rida': '👑 Heavy Rida / Bridal',
        'silk-rida': '🥻 Silk Rida',
        'new-arrivals': '✨ New Arrivals',
        'cotton-pret': '🌸 Cotton Pret',
        'boski-fabric': '🧵 Boski Fabric',
        'bags-batwas': '👜 Bags & Batwas',
        'pouches': '💄 Vanity & Topi Pouches'
      };

      navLinks.forEach(li => {
        if (li.textContent.trim().includes(catMap[cat] || '')) {
          li.classList.add('active');
        }
      });

      renderProducts();
      const catSec = document.getElementById('catalog');
      if (catSec) catSec.scrollIntoView({ behavior: 'smooth' });
    },

    handleSortChange: function (val) {
      currentSort = val;
      renderProducts();
    },

    // Instant Live Search with Real-time Dropdown
    handleSearchInput: function (val) {
      searchQuery = val || '';
      renderProducts();
      window.AimanStore.renderSearchDropdown(val);
    },

    showSearchDropdown: function () {
      const input = document.getElementById('modalSearchInput');
      window.AimanStore.renderSearchDropdown(input ? input.value : '');
    },

    renderSearchDropdown: function (query) {
      const dropdown = document.getElementById('searchLiveDropdown');
      if (!dropdown) return;

      const q = (query || '').trim().toLowerCase();
      dropdown.style.display = 'block';

      if (!q) {
        // Show Popular Suggestions & Categories
        dropdown.innerHTML = `
          <div class="search-suggestions-box">
            <div class="search-suggestions-title"><i class="fas fa-sparkles"></i> Popular Bohra Collections</div>
            <div class="search-suggestions-chips">
              <span class="search-chip" onclick="window.AimanStore.selectSearchCategory('heavy-rida')">👑 Heavy Bridal Rida</span>
              <span class="search-chip" onclick="window.AimanStore.selectSearchCategory('silk-rida')">🥻 Silk Rida</span>
              <span class="search-chip" onclick="window.AimanStore.selectSearchCategory('new-arrivals')">✨ New Arrivals</span>
              <span class="search-chip" onclick="window.AimanStore.selectSearchCategory('cotton-pret')">🌸 Cotton Pret</span>
              <span class="search-chip" onclick="window.AimanStore.selectSearchCategory('boski-fabric')">🧵 Boski Fabric</span>
              <span class="search-chip" onclick="window.AimanStore.selectSearchCategory('bags-batwas')">👜 Bags &amp; Batwas</span>
            </div>
          </div>
        `;
        return;
      }

      // Filter products by title or category
      const matches = products.filter(p => {
        const titleMatch = (p.title || '').toLowerCase().includes(q);
        const catMatch = (p.category || '').toLowerCase().includes(q);
        return titleMatch || catMatch;
      });

      if (matches.length === 0) {
        dropdown.innerHTML = `
          <div style="padding: 24px; text-align: center; color: #64748b;">
            <i class="fas fa-magnifying-glass" style="font-size: 1.8rem; color: #cbd5e1; margin-bottom: 8px; display: block;"></i>
            <p style="font-size: 0.95rem; font-weight: 600; color: #334155; margin-bottom: 4px;">Koi matching rida ya product nahi mila.</p>
            <p style="font-size: 0.82rem; margin-bottom: 12px;">Custom size naap ya bespoke stitching k liye direct WhatsApp par contact karein.</p>
            <a href="https://wa.me/${defaultPhone}?text=${encodeURIComponent('Assalam-o-Alaikum! I am searching for: ' + query + '. Can you assist me with availability or custom order?')}" target="_blank" rel="noopener noreferrer" class="search-dropdown-btn search-dropdown-btn-wa" style="display: inline-flex; margin: 0 auto;">
              <i class="fab fa-whatsapp"></i> Ask Atelier on WhatsApp
            </a>
          </div>
        `;
        return;
      }

      const itemsHtml = matches.slice(0, 6).map(p => {
        const status = p.stockStatus || 'in-stock';
        let statusBadge = `<span class="stock-badge stock-badge-instock" style="font-size:0.65rem; padding:2px 7px;"><i class="fas fa-circle-check"></i> In Stock</span>`;
        let waText = 'Order';
        let waMsg = `Assalam-o-Alaikum! I want to order: ${p.title} (Rs. ${p.price.toLocaleString()})`;

        if (status === 'booked') {
          statusBadge = `<span class="stock-badge stock-badge-booked" style="font-size:0.65rem; padding:2px 7px;"><i class="fas fa-clock"></i> Booked</span>`;
          waText = 'Custom Naap';
          waMsg = `Assalam-o-Alaikum! I saw that ${p.title} is Booked. I want to order custom stitching naap for this design.`;
        } else if (status === 'sold-out') {
          statusBadge = `<span class="stock-badge stock-badge-soldout" style="font-size:0.65rem; padding:2px 7px;"><i class="fas fa-circle-xmark"></i> Sold Out</span>`;
          waText = 'Inquire';
          waMsg = `Assalam-o-Alaikum! When will ${p.title} be restocked?`;
        }

        const waLink = `https://wa.me/${defaultPhone}?text=${encodeURIComponent(waMsg)}`;

        let catDisplay = 'Rida';
        if (p.category === 'heavy-rida') catDisplay = 'Heavy Bridal';
        else if (p.category === 'silk-rida') catDisplay = 'Silk Rida';
        else if (p.category === 'new-arrivals') catDisplay = 'New Arrival';
        else if (p.category === 'cotton-pret') catDisplay = 'Cotton Pret';
        else if (p.category === 'boski-fabric') catDisplay = 'Boski Fabric';
        else if (p.category === 'bags-batwas') catDisplay = 'Batwa';
        else if (p.category === 'pouches') catDisplay = 'Pouch';

        return `
          <div class="search-dropdown-item" onclick="window.AimanStore.openProductPage('${p.id}'); window.AimanStore.closeSearchModal();">
            <img src="${p.image || FALLBACK_PRODUCT_IMAGE}" onerror="this.onerror=null; this.src=FALLBACK_PRODUCT_IMAGE;" class="search-dropdown-thumb" alt="${p.title}" style="${p.imageStyle || ''}">
            <div class="search-dropdown-info">
              <div class="search-dropdown-title" title="${p.title}">${p.title}</div>
              <div class="search-dropdown-meta">
                <span class="search-dropdown-price">Rs. ${p.price.toLocaleString()}</span>
                ${p.regularPrice ? `<span class="search-dropdown-strike">Rs. ${p.regularPrice.toLocaleString()}</span>` : ''}
                <span class="search-dropdown-cat">${catDisplay}</span>
                ${statusBadge}
              </div>
            </div>
            <div class="search-dropdown-actions" onclick="event.stopPropagation()">
              <button type="button" class="search-dropdown-btn search-dropdown-btn-view" onclick="window.AimanStore.openProductPage('${p.id}'); window.AimanStore.closeSearchModal();" title="View Product Page">
                <i class="fas fa-bag-shopping"></i> View
              </button>
              <a href="${waLink}" target="_blank" rel="noopener noreferrer" class="search-dropdown-btn search-dropdown-btn-wa" title="WhatsApp Order">
                <i class="fab fa-whatsapp"></i> ${waText}
              </a>
            </div>
          </div>
        `;
      }).join('');

      dropdown.innerHTML = `
        <div class="search-dropdown-header">
          <span>Matching Ensembles (${matches.length})</span>
          <span style="font-size: 0.72rem; color: #94a3b8; font-weight: normal; cursor: pointer;" onclick="window.AimanStore.triggerSearch()">View all in catalog &rarr;</span>
        </div>
        ${itemsHtml}
      `;
    },

    selectSearchCategory: function (cat) {
      window.AimanStore.filterCategory(cat);
      window.AimanStore.closeSearchModal();
    },

    triggerSearch: function () {
      const input = document.getElementById('modalSearchInput');
      searchQuery = input ? input.value : '';
      renderProducts();
      window.AimanStore.closeSearchModal();
      const catSec = document.getElementById('catalog');
      if (catSec) catSec.scrollIntoView({ behavior: 'smooth' });
    },

    openSearchModal: function () {
      const modal = document.getElementById('searchModal');
      if (modal) {
        modal.style.display = 'flex';
        const input = document.getElementById('modalSearchInput');
        if (input) {
          input.focus();
          window.AimanStore.renderSearchDropdown(input.value);
        }
      }
    },
    closeSearchModal: function () {
      const modal = document.getElementById('searchModal');
      if (modal) modal.style.display = 'none';
      const dropdown = document.getElementById('searchLiveDropdown');
      if (dropdown) dropdown.style.display = 'none';
    },

    toggleMobileMenu: function () {
      const drawer = document.getElementById('mobileDrawer');
      if (drawer) drawer.style.display = drawer.style.display === 'none' ? 'block' : 'none';
    },

    // Product Detail Page & Cart Navigation
    openProductPage: function (id, pushHistory = true) {
      const p = products.find(x => String(x.id) === String(id));
      if (!p) return;

      currentPdpProduct = p;
      currentPdpQty = 1;
      currentPdpGalleryImages = buildProductGallery(p);
      currentPdpImageIndex = 0;

      let catName = '👑 Heavy Rida / Bridal';
      if (p.category === 'silk-rida') catName = '🥻 Silk Rida';
      else if (p.category === 'new-arrivals') catName = '✨ New Arrivals';
      else if (p.category === 'cotton-pret') catName = '🌸 Cotton Pret';
      else if (p.category === 'boski-fabric') catName = '🧵 Boski Fabric';
      else if (p.category === 'bags-batwas') catName = '👜 Bags & Batwas';
      else if (p.category === 'pouches') catName = '💄 Vanity & Topi Pouches';

      const curStatus = p.stockStatus || 'in-stock';
      let statusBadgeHtml = '<span class="stock-badge stock-badge-instock"><i class="fas fa-circle-check"></i> In Stock</span>';
      if (curStatus === 'booked') {
        statusBadgeHtml = '<span class="stock-badge stock-badge-booked"><i class="fas fa-clock"></i> Booked</span>';
      } else if (curStatus === 'sold-out') {
        statusBadgeHtml = '<span class="stock-badge stock-badge-soldout"><i class="fas fa-circle-xmark"></i> Sold Out</span>';
      }

      const reviews = getProductReviews(p.id);
      const reviewsHtml = reviews.length > 0 ? reviews.map(r => `
        <div class="pdp-review-card">
          <div class="pdp-review-top">
            <strong>${r.author}</strong>
            <span style="color:#f59e0b; font-size:0.85rem;">${'★'.repeat(r.rating || 5)}</span>
          </div>
          <div style="font-size:0.75rem; color:#94a3b8; margin-bottom:6px;">${r.date || 'Verified Purchase'}</div>
          <div class="pdp-review-text">${r.text}</div>
        </div>
      `).join('') : `
        <div style="text-align:center; padding:24px 16px; color:#64748b; background:#f8fafc; border-radius:8px; border:1px dashed #cbd5e1; margin-top:14px;">
          <i class="far fa-comments" style="font-size:1.6rem; color:#d4af37; margin-bottom:8px; display:block;"></i>
          <span style="font-size:0.9rem; font-weight:600; color:#334155; display:block;">Abhi tak is rida par koi customer review darj nahi hua.</span>
          <span style="font-size:0.8rem; color:#64748b;">Apna keemti experience share karne ke liye upar 'Write a review' button dabayein!</span>
        </div>
      `;

      const related = getRelatedProducts(p.id, p.category);
      const relatedHtml = related.map(item => `
        <li class="pdp-related-card" onclick="window.AimanStore.openProductPage('${item.id}')">
          <div class="pdp-related-img-box">
            ${item.discount > 0 ? `<span class="pdp-discount-badge" style="font-size:0.7rem; padding:2px 6px;">-${item.discount}%</span>` : ''}
            <img src="${item.image || FALLBACK_PRODUCT_IMAGE}" onerror="this.onerror=null; this.src=FALLBACK_PRODUCT_IMAGE;" style="${item.imageStyle || ''}" alt="${item.title}" loading="lazy">
            <button type="button" class="pdp-related-bag-btn" onclick="event.stopPropagation(); window.AimanStore.openProductPage('${item.id}')" title="View Product Details">
              <i class="fas fa-eye"></i>
            </button>
          </div>
          <div class="pdp-related-details">
            <div class="pdp-related-title-text" title="${item.title}">${item.title}</div>
            <div class="pdp-related-price-row">
              ${item.regularPrice ? `<span class="pdp-related-strike">Rs.${item.regularPrice.toLocaleString()}</span>` : ''}
              <span class="pdp-related-sale">Rs.${item.price.toLocaleString()}</span>
            </div>
          </div>
        </li>
      `).join('');

      const thumbnailsHtml = currentPdpGalleryImages.map((img, idx) => `
        <div class="pdp-thumb-item ${idx === 0 ? 'active' : ''}" id="pdpThumb_${idx}" onclick="window.AimanStore.selectGalleryImage(${idx})">
          <img src="${img || FALLBACK_PRODUCT_IMAGE}" onerror="this.onerror=null; this.src=FALLBACK_PRODUCT_IMAGE;" alt="Angle ${idx + 1}">
        </div>
      `).join('');

      const pdpEl = document.getElementById('productDetailPage');
      if (pdpEl) {
        pdpEl.innerHTML = `
          <div class="container pdp-container">
            <!-- 1. Breadcrumbs (Matching Screenshot 1) -->
            <nav class="pdp-breadcrumbs" aria-label="Breadcrumbs">
              <a href="javascript:void(0)" onclick="window.AimanStore.closeProductPage()">Home</a>
              <span class="pdp-crumb-sep">&gt;</span>
              <a href="javascript:void(0)" onclick="window.AimanStore.closeProductPage(); window.AimanStore.filterCategory('${p.category}');">Products</a>
              <span class="pdp-crumb-sep">&gt;</span>
              <span class="pdp-crumb-cat">${catName}</span>
              <span class="pdp-crumb-sep">&gt;</span>
              <span class="pdp-crumb-current">${p.title}</span>
            </nav>

            <!-- 2. Main Two-Column Layout (Desktop 2-Col, Mobile 1-Col) -->
            <div class="pdp-layout-grid">
              <!-- Left Column: Gallery (Matching Screenshot 1) -->
              <div class="pdp-gallery-col">
                <div class="pdp-main-image-wrap">
                  ${p.discount > 0 ? `<span class="pdp-discount-badge">-${p.discount}%</span>` : ''}
                  <button type="button" class="pdp-expand-btn" onclick="window.AimanStore.zoomPdpImage()" aria-label="Zoom Image" title="Fullscreen View">
                    <i class="fas fa-expand"></i>
                  </button>
                  <div id="pdpGalleryArrowsWrap">
                  ${currentPdpGalleryImages.length > 1 ? `
                  <div class="pdp-nav-arrows">
                    <button type="button" class="pdp-arrow-btn" onclick="window.AimanStore.prevGalleryImage()" aria-label="Previous Image">
                      <i class="fas fa-chevron-left"></i>
                    </button>
                    <button type="button" class="pdp-arrow-btn" onclick="window.AimanStore.nextGalleryImage()" aria-label="Next Image">
                      <i class="fas fa-chevron-right"></i>
                    </button>
                  </div>` : ''}
                  </div>
                  <img id="pdpMainImage" src="${currentPdpGalleryImages[0] || FALLBACK_PRODUCT_IMAGE}" onerror="this.onerror=null; this.src=FALLBACK_PRODUCT_IMAGE;" alt="${p.title}" class="pdp-main-img">
                </div>

                <div class="pdp-thumbnails-strip" id="pdpThumbnailsStrip" style="${currentPdpGalleryImages.length > 1 ? '' : 'display:none;'}">
                  ${thumbnailsHtml}
                </div>
              </div>

              <!-- Right Column: Info & Purchase Actions (Matching Screenshot 2) -->
              <div class="pdp-info-col">
                <h1 class="pdp-title">${p.title}</h1>
                <div class="pdp-sku-row">
                  <span>Code: <strong>AIMAN-${p.category.toUpperCase().slice(0, 3)}-KP${p.id}</strong></span>
                  ${statusBadgeHtml}
                </div>

                <div class="pdp-price-row">
                  ${p.regularPrice ? `<span class="pdp-price-regular">Rs.${p.regularPrice.toLocaleString()}.00</span>` : ''}
                  <span class="pdp-price-sale">Rs.${p.price.toLocaleString()}.00</span>
                </div>

                <div class="pdp-quantity-block">
                  <label class="pdp-qty-label">Quantity:</label>
                  <div class="pdp-qty-stepper">
                    <button type="button" class="pdp-qty-btn" onclick="window.AimanStore.changePdpQty(-1)">-</button>
                    <span class="pdp-qty-val" id="pdpQtyDisplay">1</span>
                    <button type="button" class="pdp-qty-btn" onclick="window.AimanStore.changePdpQty(1)">+</button>
                  </div>
                </div>

                <!-- 2 High-Converting Direct Purchase Buttons (Zero Add to Cart Clutter) -->
                <div class="pdp-actions-stack">
                  <button type="button" class="pdp-btn pdp-btn-buynow" onclick="window.AimanStore.buyNowPdp()">
                    BUY IT NOW
                  </button>
                  <button type="button" class="pdp-btn pdp-btn-whatsapp" onclick="window.AimanStore.orderWhatsAppPdp()">
                    <i class="fab fa-whatsapp"></i> ORDER VIA WHATSAPP
                  </button>
                </div>

                <!-- Cash on Delivery & Nationwide Trust Box (Exact Match to Screenshot 2) -->
                <div class="pdp-trust-box">
                  <div class="pdp-trust-top">
                    <div class="pdp-check-circle"><i class="fas fa-check"></i></div>
                    <div class="pdp-trust-top-text">
                      <strong>Cash on Delivery available nationwide</strong>
                      <span>Pay when you receive your order</span>
                    </div>
                  </div>
                  <div class="pdp-trust-features-row">
                    <div class="pdp-trust-feature">
                      <div class="pdp-feat-icon"><i class="fas fa-truck-fast"></i></div>
                      <strong>2-4 Days</strong>
                      <span>Pakistan-wide</span>
                    </div>
                    <div class="pdp-trust-feature">
                      <div class="pdp-feat-icon"><i class="fas fa-rotate-left"></i></div>
                      <strong>7-Day Exchange</strong>
                      <span>Hassle-free</span>
                    </div>
                    <div class="pdp-trust-feature">
                      <div class="pdp-feat-icon"><i class="fas fa-box-open"></i></div>
                      <strong>Free delivery</strong>
                      <span>all across Pakistan</span>
                    </div>
                  </div>
                </div>

                <!-- Collapsible Accordions (Exact Match to Screenshot 2) -->
                <div class="pdp-accordions-wrap">
                  <div class="pdp-accordion-item active" id="accProductDetails">
                    <button type="button" class="pdp-accordion-header" onclick="window.AimanStore.togglePdpAccordion('accProductDetails')">
                      <span>Product Details</span>
                      <span class="acc-indicator">-</span>
                    </button>
                    <div class="pdp-accordion-content">
                      <div class="pdp-specs-table">
                        <p><strong>Fabric:</strong> Premium Luxury Cotton Lawn / Pure Silk / Boski</p>
                        <p><strong>Craftsmanship:</strong> Bespoke Dawoodi Bohra Needlework, Detailed Pardi, Matching Borders</p>
                        <p><strong>Includes:</strong> Complete Libas / Rida with matching accessories &amp; custom naap tailoring</p>
                        <p><strong>Delivery:</strong> Free Nationwide TCS Express with live parcel tracking</p>
                      </div>
                    </div>
                  </div>

                  <div class="pdp-accordion-item" id="accDeliveryShipping">
                    <button type="button" class="pdp-accordion-header" onclick="window.AimanStore.togglePdpAccordion('accDeliveryShipping')">
                      <span>Delivery &amp; TCS Shipping</span>
                      <span class="acc-indicator">+</span>
                    </button>
                    <div class="pdp-accordion-content">
                      <p>Orders within Karachi are delivered within 24–48 hours. Nationwide deliveries to Lahore, Rawalpindi, Islamabad, Faisalabad, Multan, Hyderabad and other cities are dispatched via TCS Express within 2–4 business days with zero shipping fee.</p>
                    </div>
                  </div>

                  <div class="pdp-accordion-item" id="accCareInstructions">
                    <button type="button" class="pdp-accordion-header" onclick="window.AimanStore.togglePdpAccordion('accCareInstructions')">
                      <span>Care Instructions</span>
                      <span class="acc-indicator">+</span>
                    </button>
                    <div class="pdp-accordion-content">
                      <p>Dry clean recommended for heavy bridal and zardozi ridas. For everyday cotton pret, gentle hand wash in mild detergent with cold water. Iron on reverse at moderate temperature.</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            <!-- 3. Customer Reviews Section (Exact Match to Screenshot 3) -->
            <section class="pdp-reviews-section">
              <h2 class="pdp-reviews-title">Customer Reviews</h2>
              <div class="pdp-rating-stars-row">
                <span class="pdp-stars">⭐⭐⭐⭐⭐</span>
              </div>
              <p class="pdp-reviews-lead">${reviews.length} Verified Client Reviews</p>
              <button type="button" class="pdp-btn-review" onclick="window.AimanStore.openReviewModal()">
                Write a review
              </button>

              <div class="pdp-reviews-list" id="pdpReviewsList">
                ${reviewsHtml}
              </div>
            </section>

            <!-- 4. Related Products Section (Exact Match to Screenshot 3 & 4) -->
            <section class="pdp-related-section">
              <h2 class="pdp-related-title">Related Products</h2>
              <ul class="pdp-related-grid">
                ${relatedHtml}
              </ul>
            </section>
          </div>
        `;
      }

      const home = document.getElementById('homePageView');
      const pdp = document.getElementById('productDetailPage');
      if (home) home.style.display = 'none';
      if (pdp) pdp.style.display = 'block';

      window.scrollTo({ top: 0, behavior: 'smooth' });

      // Lazily hydrate extra product gallery angles when opening a lite catalog item
      if (pdpEl && p._lite && !p._fullLoaded && typeof fetch === 'function') {
        const verParam = p._v ? `?lite=1&v=${encodeURIComponent(p._v)}` : '?lite=1';
        fetch(`/api/products/${encodeURIComponent(p.id)}${verParam}`)
          .then(r => (r.ok ? r.json() : null))
          .then(json => {
            const fullProd = json && json.data ? json.data : null;
            if (!fullProd) return;
            p.gallery = Array.isArray(fullProd.gallery) ? fullProd.gallery : [];
            p.galleryImages = p.gallery;
            p._fullLoaded = true;
            if (currentPdpProduct && String(currentPdpProduct.id) === String(p.id)) {
              currentPdpGalleryImages = buildProductGallery(p);
              const stripEl = document.getElementById('pdpThumbnailsStrip');
              const arrowsWrap = document.getElementById('pdpGalleryArrowsWrap');
              if (stripEl && currentPdpGalleryImages.length > 1) {
                stripEl.innerHTML = currentPdpGalleryImages.map((img, idx) => `
                  <div class="pdp-thumb-item ${idx === currentPdpImageIndex ? 'active' : ''}" id="pdpThumb_${idx}" onclick="window.AimanStore.selectGalleryImage(${idx})">
                    <img src="${img || FALLBACK_PRODUCT_IMAGE}" onerror="this.onerror=null; this.src=FALLBACK_PRODUCT_IMAGE;" alt="Angle ${idx + 1}">
                  </div>
                `).join('');
                stripEl.style.display = '';
              }
              if (arrowsWrap && currentPdpGalleryImages.length > 1) {
                arrowsWrap.innerHTML = `
                  <div class="pdp-nav-arrows">
                    <button type="button" class="pdp-arrow-btn" onclick="window.AimanStore.prevGalleryImage()" aria-label="Previous Image">
                      <i class="fas fa-chevron-left"></i>
                    </button>
                    <button type="button" class="pdp-arrow-btn" onclick="window.AimanStore.nextGalleryImage()" aria-label="Next Image">
                      <i class="fas fa-chevron-right"></i>
                    </button>
                  </div>`;
              }
            }
          })
          .catch(() => {});
      }

      if (pushHistory) {
        history.pushState({ productId: p.id }, '', '#product-' + p.id);
      }
    },

    closeProductPage: function (pushHistory = true) {
      const home = document.getElementById('homePageView');
      const pdp = document.getElementById('productDetailPage');
      if (home) home.style.display = 'block';
      if (pdp) pdp.style.display = 'none';

      if (pushHistory) {
        history.pushState({}, '', window.location.pathname);
      }
    },

    selectGalleryImage: function (idx) {
      currentPdpImageIndex = idx;
      const mainImg = document.getElementById('pdpMainImage');
      if (mainImg && currentPdpGalleryImages[idx]) {
        mainImg.style.opacity = '0.3';
        setTimeout(() => {
          mainImg.src = currentPdpGalleryImages[idx];
          mainImg.style.opacity = '1';
        }, 120);
      }
      document.querySelectorAll('.pdp-thumb-item').forEach((el, i) => {
        el.classList.toggle('active', i === idx);
      });
    },

    nextGalleryImage: function () {
      if (currentPdpGalleryImages.length <= 1) return;
      currentPdpImageIndex = (currentPdpImageIndex + 1) % currentPdpGalleryImages.length;
      window.AimanStore.selectGalleryImage(currentPdpImageIndex);
    },

    prevGalleryImage: function () {
      if (currentPdpGalleryImages.length <= 1) return;
      currentPdpImageIndex = (currentPdpImageIndex - 1 + currentPdpGalleryImages.length) % currentPdpGalleryImages.length;
      window.AimanStore.selectGalleryImage(currentPdpImageIndex);
    },

    zoomPdpImage: function () {
      const modal = document.getElementById('imageZoomModal');
      const img = document.getElementById('zoomModalImg');
      if (modal && img && currentPdpGalleryImages[currentPdpImageIndex]) {
        img.src = currentPdpGalleryImages[currentPdpImageIndex];
        modal.style.display = 'flex';
      }
    },

    changePdpQty: function (delta) {
      currentPdpQty = Math.max(1, currentPdpQty + delta);
      const disp = document.getElementById('pdpQtyDisplay');
      if (disp) disp.textContent = currentPdpQty;
    },

    addToCartPdp: function () {
      if (!currentPdpProduct) return;
      const p = currentPdpProduct;
      const existing = cartItems.find(x => String(x.id) === String(p.id));
      if (existing) {
        existing.qty = (Number(existing.qty) || 1) + currentPdpQty;
      } else {
        cartItems.push({
          id: p.id,
          title: p.title,
          price: p.price,
          image: p.image,
          qty: currentPdpQty
        });
      }
      localStorage.setItem('aiman_cart', JSON.stringify(cartItems));
      updateHeaderCartBadge();

      const toast = document.getElementById('cartNotificationToast');
      const msg = document.getElementById('cartToastMessage');
      if (toast && msg) {
        msg.textContent = `"${p.title}" added to shopping bag! (Qty: ${currentPdpQty})`;
        toast.style.display = 'flex';
        clearTimeout(window._cartToastTimer);
        window._cartToastTimer = setTimeout(() => {
          toast.style.display = 'none';
        }, 3500);
      }
    },

    quickAddToCart: function (id) {
      const p = products.find(x => String(x.id) === String(id));
      if (!p) return;
      const existing = cartItems.find(x => String(x.id) === String(p.id));
      if (existing) {
        existing.qty = (Number(existing.qty) || 1) + 1;
      } else {
        cartItems.push({
          id: p.id,
          title: p.title,
          price: p.price,
          image: p.image,
          qty: 1
        });
      }
      localStorage.setItem('aiman_cart', JSON.stringify(cartItems));
      updateHeaderCartBadge();

      const toast = document.getElementById('cartNotificationToast');
      const msg = document.getElementById('cartToastMessage');
      if (toast && msg) {
        msg.textContent = `"${p.title}" added to shopping bag!`;
        toast.style.display = 'flex';
        clearTimeout(window._cartToastTimer);
        window._cartToastTimer = setTimeout(() => {
          toast.style.display = 'none';
        }, 3500);
      }
    },

    buyNowPdp: function () {
      if (!currentPdpProduct) return;
      const p = currentPdpProduct;
      const totalAmount = p.price * currentPdpQty;
      const msg = `✨ *Assalam-o-Alaikum Aiman Collection!* ✨\n\nI want to *BUY IT NOW* with Cash on Delivery:\n👑 *Product:* ${p.title}\n🔖 *Code:* AIMAN-${p.category.toUpperCase().slice(0, 3)}-KP${p.id}\n🔢 *Quantity:* ${currentPdpQty}\n💰 *Unit Price:* Rs. ${p.price.toLocaleString()}\n💎 *Total Amount:* Rs. ${totalAmount.toLocaleString()}\n🚚 *Shipping:* Free Nationwide TCS Delivery\n\nPlease confirm order dispatch.`;
      window.open(`https://wa.me/${defaultPhone}?text=${encodeURIComponent(msg)}`, '_blank');
    },

    orderWhatsAppPdp: function () {
      if (!currentPdpProduct) return;
      const p = currentPdpProduct;
      const totalAmount = p.price * currentPdpQty;
      const msg = `✨ *Assalam-o-Alaikum Aiman Collection!* ✨\n\nI am inquiring about:\n👑 *Product:* ${p.title}\n🔖 *Code:* AIMAN-${p.category.toUpperCase().slice(0, 3)}-KP${p.id}\n🔢 *Quantity:* ${currentPdpQty}\n💰 *Price:* Rs. ${totalAmount.toLocaleString()}\n\nCould you please share custom naap details, fabric feel, and delivery schedule?`;
      window.open(`https://wa.me/${defaultPhone}?text=${encodeURIComponent(msg)}`, '_blank');
    },

    togglePdpAccordion: function (id) {
      const item = document.getElementById(id);
      if (!item) return;
      const isActive = item.classList.contains('active');
      item.classList.toggle('active', !isActive);
      const ind = item.querySelector('.acc-indicator');
      if (ind) ind.textContent = isActive ? '+' : '-';
    },

    openCartDrawer: function () {
      const overlay = document.getElementById('cartDrawerOverlay');
      const list = document.getElementById('cartDrawerItemsList');
      const subtotalEl = document.getElementById('cartSubtotalDisplay');
      if (!overlay || !list) return;

      if (cartItems.length === 0) {
        list.innerHTML = `
          <div style="text-align:center; padding:50px 20px; color:#64748b;">
            <i class="fas fa-bag-shopping" style="font-size:2.8rem; color:#cbd5e1; margin-bottom:12px; display:block;"></i>
            <h4 style="color:#1e293b; margin-bottom:6px;">Your Shopping Bag is Empty</h4>
            <p style="font-size:0.85rem; margin-bottom:18px;">Discover our handcrafted Bohra bridal ridas and festive pret.</p>
            <button type="button" class="admin-btn admin-btn-primary" onclick="window.AimanStore.closeCartDrawer(); window.AimanStore.closeProductPage();">
              Explore Collections
            </button>
          </div>
        `;
        if (subtotalEl) subtotalEl.textContent = 'Rs. 0.00';
      } else {
        const subtotal = cartItems.reduce((sum, item) => sum + (Number(item.price) * (Number(item.qty) || 1)), 0);
        if (subtotalEl) subtotalEl.textContent = `Rs. ${subtotal.toLocaleString()}.00`;

        list.innerHTML = cartItems.map(item => `
          <div class="cart-drawer-item">
            <img src="${item.image || FALLBACK_PRODUCT_IMAGE}" onerror="this.onerror=null; this.src=FALLBACK_PRODUCT_IMAGE;" class="cart-drawer-thumb" alt="${item.title}">
            <div class="cart-drawer-info">
              <div class="cart-drawer-title" title="${item.title}">${item.title}</div>
              <div class="cart-drawer-price">Rs. ${Number(item.price).toLocaleString()}</div>
              <div class="cart-drawer-qty-row">
                <div class="pdp-qty-stepper" style="height:28px; width:80px;">
                  <button type="button" class="pdp-qty-btn" style="width:24px; font-size:0.9rem;" onclick="window.AimanStore.changeCartItemQty('${item.id}', -1)">-</button>
                  <span class="pdp-qty-val" style="font-size:0.85rem;">${item.qty}</span>
                  <button type="button" class="pdp-qty-btn" style="width:24px; font-size:0.9rem;" onclick="window.AimanStore.changeCartItemQty('${item.id}', 1)">+</button>
                </div>
                <button type="button" class="cart-drawer-del-btn" onclick="window.AimanStore.removeCartItem('${item.id}')" title="Remove item">
                  <i class="fas fa-trash-can"></i>
                </button>
              </div>
            </div>
          </div>
        `).join('');
      }

      updateHeaderCartBadge();
      overlay.style.display = 'flex';
    },

    closeCartDrawer: function () {
      const overlay = document.getElementById('cartDrawerOverlay');
      if (overlay) overlay.style.display = 'none';
    },

    changeCartItemQty: function (id, delta) {
      const item = cartItems.find(x => String(x.id) === String(id));
      if (!item) return;
      item.qty = (Number(item.qty) || 1) + delta;
      if (item.qty <= 0) {
        cartItems = cartItems.filter(x => String(x.id) !== String(id));
      }
      localStorage.setItem('aiman_cart', JSON.stringify(cartItems));
      window.AimanStore.openCartDrawer();
    },

    removeCartItem: function (id) {
      cartItems = cartItems.filter(x => String(x.id) !== String(id));
      localStorage.setItem('aiman_cart', JSON.stringify(cartItems));
      window.AimanStore.openCartDrawer();
    },

    checkoutCartWhatsApp: function () {
      if (cartItems.length === 0) return;
      const subtotal = cartItems.reduce((sum, item) => sum + (Number(item.price) * (Number(item.qty) || 1)), 0);
      let itemsList = cartItems.map((item, i) => `${i + 1}. *${item.title}* (Qty: ${item.qty}) — Rs. ${(item.price * item.qty).toLocaleString()}`).join('\n');
      const msg = `✨ *Assalam-o-Alaikum Aiman Collection!* ✨\n\nI want to place an order for my shopping bag:\n\n${itemsList}\n\n💰 *Total Amount:* Rs. ${subtotal.toLocaleString()}\n🚚 *Shipping:* Free Nationwide TCS Delivery\n\nPlease confirm availability and payment details.`;
      window.open(`https://wa.me/${defaultPhone}?text=${encodeURIComponent(msg)}`, '_blank');
    },

    checkoutCartCOD: async function () {
      if (cartItems.length === 0) return;
      const subtotal = cartItems.reduce((sum, item) => sum + (Number(item.price) * (Number(item.qty) || 1)), 0);
      const totalQty = cartItems.reduce((sum, item) => sum + (Number(item.qty) || 1), 0);
      const name = prompt('Cash on Delivery Order:\nApna Naam Darj Karein:', 'Bohra Customer');
      if (!name) return;
      const phone = prompt('WhatsApp / Contact Number:', '03001234567') || '';
      const address = prompt('Complete Delivery Address & City (Pakistan):', 'Karachi') || '';

      const newSale = {
        id: 'ORD-' + Math.floor(1000 + Math.random() * 9000),
        date: new Date().toISOString().split('T')[0],
        productName: cartItems.map(x => `${x.title} (x${x.qty})`).join(', '),
        customerName: `${name} (${address})`,
        phone: phone,
        quantity: totalQty,
        unitPrice: totalQty > 0 ? Math.round(subtotal / totalQty) : subtotal,
        unitCost: 0,
        sellingPrice: totalQty > 0 ? Math.round(subtotal / totalQty) : subtotal,
        amount: subtotal,
        totalRevenue: subtotal,
        costPrice: 0,
        totalCost: 0,
        netProfit: subtotal,
        profit: subtotal,
        paymentMethod: 'Cash on Delivery (COD)',
        status: 'Sold - In Stitching'
      };

      const orderPayload = {
        id: 'ord-' + Date.now(),
        orderNumber: newSale.id,
        customerName: name,
        customerPhone: phone,
        shippingAddress: address,
        city: address || 'Karachi',
        subtotal: subtotal,
        total: subtotal,
        paymentMethod: 'CASH_ON_DELIVERY',
        items: cartItems.map(x => ({
          productId: String(x.id),
          productName: x.title,
          productImage: x.image || '',
          price: Number(x.price) || 0,
          quantity: Number(x.qty) || 1
        }))
      };

      try {
        await fetch('/api/orders', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(orderPayload)
        });
      } catch (err) {
        console.warn('Order API sync note:', err);
      }

      salesLedger.unshift(newSale);
      safeSetLocalStorage('aiman_sales', salesLedger);
      AimanIDB.set('sales', salesLedger);

      cartItems = [];
      localStorage.setItem('aiman_cart', JSON.stringify(cartItems));
      updateHeaderCartBadge();
      window.AimanStore.closeCartDrawer();
      updateSalesDashboard();

      alert(`🎉 Shukriya ${name}!\nAapka Cash on Delivery order kamyabi se darj ho chuka hai (Total: Rs. ${subtotal.toLocaleString()}). TCS parcel dispatch details aapko WhatsApp par bhej di jaengi.`);
    },

    openReviewModal: function () {
      if (!currentPdpProduct) return;
      const modal = document.getElementById('writeReviewModal');
      const label = document.getElementById('reviewProductTitleLabel');
      if (label) label.textContent = `Product: ${currentPdpProduct.title}`;
      if (modal) modal.style.display = 'flex';
    },

    closeReviewModal: function () {
      const modal = document.getElementById('writeReviewModal');
      if (modal) modal.style.display = 'none';
    },

    setReviewRating: function (stars) {
      const valInput = document.getElementById('reviewRatingVal');
      if (valInput) valInput.value = stars;
      const starSpans = document.querySelectorAll('#starRatingPicker .star-pick');
      starSpans.forEach((s, idx) => {
        s.classList.toggle('active', idx < stars);
      });
    },

    submitReview: async function (e) {
      e.preventDefault();
      if (!currentPdpProduct) return;
      const rating = Number(document.getElementById('reviewRatingVal').value) || 5;
      const author = document.getElementById('reviewAuthorInput').value.trim();
      const text = document.getElementById('reviewTextInput').value.trim();

      const pId = currentPdpProduct.id;
      if (!productReviews[pId]) {
        productReviews[pId] = [...getProductReviews(pId)];
      }
      const revItem = {
        id: 'rev-' + Date.now(),
        productId: String(pId),
        productName: currentPdpProduct.title || currentPdpProduct.name || '',
        customerName: author + ' (Verified Client)',
        author: author + ' (Verified Client)',
        rating: rating,
        date: new Date().toISOString().split('T')[0],
        comment: text,
        text: text
      };
      productReviews[pId].unshift(revItem);
      safeSetLocalStorage('aiman_reviews', productReviews);

      try {
        await fetch('/api/reviews', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(revItem)
        });
      } catch (err) {
        console.warn('MongoDB review save note:', err);
      }

      window.AimanStore.closeReviewModal();
      e.target.reset();
      window.AimanStore.setReviewRating(5);

      const list = document.getElementById('pdpReviewsList');
      if (list) {
        list.innerHTML = productReviews[pId].map(r => `
          <div class="pdp-review-card">
            <div class="pdp-review-top">
              <strong>${escapeHtml(r.author || r.customerName)}</strong>
              <span style="color:#f59e0b; font-size:0.85rem;">${'★'.repeat(r.rating || 5)}</span>
            </div>
            <div style="font-size:0.75rem; color:#94a3b8; margin-bottom:6px;">${escapeHtml(r.date || 'Verified Purchase')}</div>
            <div class="pdp-review-text">${escapeHtml(r.text || r.comment)}</div>
          </div>
        `).join('');
      }

      alert('⭐ Shukriya! Aapka review kamyabi se submit ho gaya.');
    },

    // Backward compatibility for quick view
    openQuickView: function (id) {
      window.AimanStore.openProductPage(id);
    },

    closeQuickView: function () {
      window.AimanStore.closeProductPage();
    },

    // Storefront Hero Slider Controls
    nextSlide: function () {
      const slides = getActiveBannerSlides();
      if (slides.length <= 1) return;
      currentSlideIndex = (currentSlideIndex + 1) % slides.length;
      updateSliderDisplay();
    },

    prevSlide: function () {
      const slides = getActiveBannerSlides();
      if (slides.length <= 1) return;
      currentSlideIndex = (currentSlideIndex - 1 + slides.length) % slides.length;
      updateSliderDisplay();
    },

    goToSlide: function (idx) {
      const slides = getActiveBannerSlides();
      if (slides.length === 0) return;
      currentSlideIndex = Number(idx) % slides.length;
      updateSliderDisplay();
      startHeroSlider();
    },

    // Shared Bridge for admin.js
    _bridge: {
      getState: function () {
        return {
          products,
          salesLedger,
          expensesList,
          ordersList,
          reviewsList,
          stitchingList,
          heroSettings,
          categoryCards,
          defaultBannerSlides,
          defaultCategoryCards,
          defaultPhone,
          FALLBACK_PRODUCT_IMAGE
        };
      },
      setProducts: function (list) {
        products = Array.isArray(list) ? list : [];
        lastSyncMeta.productsKey = null;
        persistSyncMeta();
        safeSetLocalStorage('aiman_products', products);
        AimanIDB.set('products', products);
      },
      setSalesLedger: function (list) {
        salesLedger = Array.isArray(list) ? list : [];
        lastSyncMeta.salesKey = null;
        persistSyncMeta();
        safeSetLocalStorage('aiman_sales', salesLedger);
        AimanIDB.set('sales', salesLedger);
      },
      setExpenses: function (list) {
        expensesList = Array.isArray(list) ? list : [];
        lastSyncMeta.expensesCount = null;
        AimanIDB.set('expenses', expensesList);
      },
      setOrders: function (list) {
        ordersList = Array.isArray(list) ? list : [];
      },
      setReviews: function (list) {
        reviewsList = Array.isArray(list) ? list : [];
      },
      setStitching: function (list) {
        stitchingList = Array.isArray(list) ? list : [];
      },
      setHeroSettings: function (val) {
        heroSettings = val;
        lastSyncMeta.settingsKey = null;
        persistSyncMeta();
        safeSetLocalStorage('aiman_hero_settings', heroSettings);
        AimanIDB.set('heroSettings', heroSettings);
      },
      setCategoryCards: function (val) {
        categoryCards = val;
        lastSyncMeta.settingsKey = null;
        persistSyncMeta();
        safeSetLocalStorage('aiman_category_cards', categoryCards);
        AimanIDB.set('categoryCards', categoryCards);
      },
      setSlideIndex: function (i) {
        currentSlideIndex = Number(i) || 0;
      },
      getActiveBannerSlides,
      renderProducts,
      renderHeroSlider,
      renderCategoryCards,
      applyHeroSettings,
      startHeroSlider,
      stopHeroSlider,
      normalizeCategory,
      compressImageWithInfo,
      compressImageFile,
      uploadImageToServer,
      updateCategoryCardPreview,
      escapeHtml,
      fetchLocalApiProducts: (versionTag, metaKey) => fetchLocalApiProducts(versionTag, metaKey),
      fetchLocalApiSales: (metaKey) => fetchLocalApiSales(metaKey),
      fetchLocalApiSettings: (versionTag, metaKey) => fetchLocalApiSettings(versionTag, metaKey),
      fetchAdminExtras: () => fetchAdminExtras(),
      syncViaMeta: (opts) => checkSyncMetaAndPull(opts),
      setAdminDirty: (key, dirty) => { adminDirtyFlags[key] = Boolean(dirty); }
    }
  };

  // Keyboard and hover controls
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      const subOpen = ['adminConfirmModal', 'adminQuickSaleModal', 'adminEditSaleModal', 'adminAuthModal']
        .some(id => { const el = document.getElementById(id); return el && el.style.display === 'flex'; });
      window.AimanStore.closeSearchModal();
      window.AimanStore.closeQuickView();
      if (!subOpen && typeof window.AimanStore.closeAdminSuite === 'function') {
        window.AimanStore.closeAdminSuite();
      }
      window.AimanStore.closeCartDrawer();
      window.AimanStore.closeReviewModal();
      const zoom = document.getElementById('imageZoomModal');
      if (zoom) zoom.style.display = 'none';
    }
  });

  // URL Hash & History Routing for Product Detail Page
  window.addEventListener('popstate', () => {
    const hash = window.location.hash;
    if (hash && hash.startsWith('#product-')) {
      const id = hash.replace('#product-', '');
      window.AimanStore.openProductPage(id, false);
    } else {
      window.AimanStore.closeProductPage(false);
    }
  });

  window.addEventListener('hashchange', () => {
    const hash = window.location.hash;
    if (hash && hash.startsWith('#product-')) {
      const id = hash.replace('#product-', '');
      window.AimanStore.openProductPage(id, false);
    } else if (!hash || hash === '#' || hash === '#catalog') {
      window.AimanStore.closeProductPage(false);
    }
  });

  const catMarquee = document.getElementById('categoryMarqueeContainer');
  if (catMarquee) {
    let isDown = false;
    let startX;
    let scrollLeft;

    catMarquee.addEventListener('mousedown', e => {
      isDown = true;
      catMarquee.classList.add('active');
      startX = e.pageX - catMarquee.offsetLeft;
      scrollLeft = catMarquee.scrollLeft;
    });

    catMarquee.addEventListener('mouseleave', () => {
      isDown = false;
    });

    catMarquee.addEventListener('mouseup', () => {
      isDown = false;
    });

    catMarquee.addEventListener('mousemove', e => {
      if (!isDown) return;
      e.preventDefault();
      const x = e.pageX - catMarquee.offsetLeft;
      const walk = (x - startX) * 1.6;
      catMarquee.scrollLeft = scrollLeft - walk;
    });
  }

  // Smart lightweight sync state (prevents 5MB/8s polling & form overwrites)
  const adminDirtyFlags = { hero: false, categoryCards: false, productForm: false, saleForm: false };
  const lastSyncMeta = (function () {
    const empty = { productsKey: null, salesKey: null, settingsKey: null, expensesCount: null, ordersCount: null };
    try {
      const v = localStorage.getItem('aiman_cache_ver');
      if (v !== CACHE_KEY_VERSION || !hasSyncProductsCache) return empty;
      const saved = JSON.parse(localStorage.getItem('aiman_sync_meta'));
      if (saved && saved.cacheVer === CACHE_KEY_VERSION) {
        return {
          productsKey: saved.productsKey || null,
          salesKey: saved.salesKey || null,
          settingsKey: (heroSettings && saved.settingsKey) ? saved.settingsKey : null,
          expensesCount: saved.expensesCount ?? null,
          ordersCount: saved.ordersCount ?? null
        };
      }
    } catch (e) {}
    return empty;
  })();

  function isAdminPanelVisible() {
    const modal = document.getElementById('adminSuiteModal');
    return Boolean(modal && modal.style.display && modal.style.display !== 'none');
  }

  function isAdminEditingInput() {
    const ae = document.activeElement;
    if (!ae) return false;
    const modal = document.getElementById('adminSuiteModal');
    return Boolean(modal && modal.contains(ae) && (ae.tagName === 'INPUT' || ae.tagName === 'SELECT' || ae.tagName === 'TEXTAREA'));
  }

  // Strict Zero Horizontal Drift Lock for Mobile
  if ('scrollRestoration' in history) {
    history.scrollRestoration = 'manual';
  }
  function lockZeroHorizontalScroll() {
    if (window.scrollX !== 0) {
      window.scrollTo(0, window.scrollY);
    }
    if (document.documentElement.scrollLeft !== 0) {
      document.documentElement.scrollLeft = 0;
    }
    if (document.body && document.body.scrollLeft !== 0) {
      document.body.scrollLeft = 0;
    }
  }
  window.addEventListener('scroll', lockZeroHorizontalScroll, { passive: true });
  window.addEventListener('resize', lockZeroHorizontalScroll);
  window.addEventListener('orientationchange', lockZeroHorizontalScroll);

  // Dedicated MongoDB Atlas Real-Time Catalog & Image Sync (Edge-cached lite payload)
  function persistSyncMeta() {
    const payload = {
      cacheVer: CACHE_KEY_VERSION,
      productsKey: lastSyncMeta.productsKey,
      salesKey: lastSyncMeta.salesKey,
      settingsKey: lastSyncMeta.settingsKey,
      expensesCount: lastSyncMeta.expensesCount,
      ordersCount: lastSyncMeta.ordersCount
    };
    safeSetLocalStorage('aiman_sync_meta', payload);
    AimanIDB.set('syncMeta', payload);
  }

  async function fetchLocalApiProducts(versionTag = '', expectedMetaKey = null) {
    if (typeof fetch !== 'function') return [];
    try {
      const qs = versionTag ? `?lite=1&v=${encodeURIComponent(versionTag)}` : '?lite=1';
      const res = await fetch(`/api/products${qs}`, versionTag ? { cache: 'default' } : { cache: 'no-store' });
      if (!res.ok) return products;
      const json = await res.json();
      const list = Array.isArray(json) ? json : (json && Array.isArray(json.data) ? json.data : []);
      if (Array.isArray(list)) {
        const cleanList = list.map(d => ({
          id: d.id,
          title: d.title || d.name || 'Bohra Libas Ensemble',
          name: d.title || d.name || 'Bohra Libas Ensemble',
          category: normalizeCategory(d.category),
          price: Number(d.price) || 0,
          costPrice: Number(d.costPrice) || 0,
          regularPrice: Number(d.regularPrice || d.originalPrice) || 0,
          discount: Number(d.discount) || 0,
          fabric: d.fabric || '',
          description: d.description || '',
          image: (d.image && d.image.startsWith('data:image') && knownImageMap[d.id]) ? knownImageMap[d.id] : (d.image || ''),
          imageStyle: d.imageStyle || '',
          gallery: Array.isArray(d.gallery) ? d.gallery : (Array.isArray(d.galleryImages) ? d.galleryImages : []),
          _lite: Boolean(d._lite),
          _fullLoaded: Boolean(d._fullLoaded),
          _v: d._v || '',
          stockStatus: d.stockStatus || (d.isSoldOut ? 'sold-out' : (d.isBooked ? 'booked' : 'in-stock')),
          isNew: Boolean(d.isNew ?? d.isNewArrival),
          isSale: Boolean(d.isSale ?? d.onSale),
          bestSeller: Boolean(d.bestSeller ?? d.isFeatured)
        }));

        products = cleanList;
        if (expectedMetaKey) lastSyncMeta.productsKey = expectedMetaKey;
        safeSetLocalStorage('aiman_products', products);
        AimanIDB.set('products', products);
        persistSyncMeta();
        renderProducts();
        if (isAdminPanelVisible()) {
          renderAdminProducts();
          updateSalesDashboard();
          if (window.AimanStore && typeof window.AimanStore.refreshAdminExtraTabs === 'function') {
            window.AimanStore.refreshAdminExtraTabs();
          }
        }
        return products;
      }
    } catch (err) {
      console.warn('MongoDB products sync notice:', err);
    }
    return products;
  }

  // Dedicated MongoDB Atlas Real-Time Sales Ledger Sync (Admin only)
  async function fetchLocalApiSales(expectedMetaKey = null) {
    if (typeof fetch !== 'function') return salesLedger;
    try {
      const res = await fetch('/api/sales', { cache: 'no-store' });
      if (!res.ok) return salesLedger;
      const json = await res.json();
      const list = Array.isArray(json) ? json : (json && Array.isArray(json.data) ? json.data : []);
      if (Array.isArray(list)) {
        salesLedger = list;
        if (expectedMetaKey) lastSyncMeta.salesKey = expectedMetaKey;
        safeSetLocalStorage('aiman_sales', salesLedger);
        AimanIDB.set('sales', salesLedger);
        persistSyncMeta();
        if (isAdminPanelVisible()) {
          updateSalesDashboard();
          if (window.AimanStore && typeof window.AimanStore.refreshAdminExtraTabs === 'function') {
            window.AimanStore.refreshAdminExtraTabs();
          }
        }
        return salesLedger;
      }
    } catch (e) {}
    return salesLedger;
  }

  // Dedicated MongoDB Atlas Real-Time Settings (Hero Banners & Category Pictures, Edge-cached lite payload)
  async function fetchLocalApiSettings(versionTag = '', expectedMetaKey = null) {
    if (typeof fetch !== 'function') return;
    try {
      const qs = versionTag ? `?lite=1&v=${encodeURIComponent(versionTag)}` : '?lite=1';
      const res = await fetch(`/api/settings${qs}`, versionTag ? { cache: 'default' } : { cache: 'no-store' });
      if (!res.ok) return;
      const json = await res.json();
      const data = (json && json.data) ? json.data : json;
      if (data && typeof data === 'object') {
        if (data.heroSettings && typeof data.heroSettings === 'object') {
          heroSettings = data.heroSettings;
          safeSetLocalStorage('aiman_hero_settings', heroSettings);
          AimanIDB.set('heroSettings', heroSettings);
          applyHeroSettings();
          if (isAdminPanelVisible() && !adminDirtyFlags.hero && !isAdminEditingInput()) {
            renderAdminHeroSlides();
          }
        }
        if (Array.isArray(data.categoryCards) && data.categoryCards.length > 0) {
          categoryCards = data.categoryCards;
          safeSetLocalStorage('aiman_category_cards', categoryCards);
          AimanIDB.set('categoryCards', categoryCards);
          renderCategoryCards();
          if (isAdminPanelVisible() && !adminDirtyFlags.categoryCards && !isAdminEditingInput()) {
            renderAdminCategoryCards();
          }
        }
        if (expectedMetaKey) lastSyncMeta.settingsKey = expectedMetaKey;
        persistSyncMeta();
      }
    } catch (e) {}
  }

  // Fetch Expenses, Orders, Stitching Inquiries & Reviews for Admin Console
  async function fetchAdminExtras() {
    if (typeof fetch !== 'function') return;
    try {
      const [expRes, ordRes, revRes, stRes] = await Promise.all([
        fetch('/api/expenses', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null),
        fetch('/api/orders', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null),
        fetch('/api/reviews', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null),
        fetch('/api/custom-stitching', { cache: 'no-store' }).then(r => r.ok ? r.json() : null).catch(() => null)
      ]);

      if (expRes && Array.isArray(expRes.data)) {
        expensesList = expRes.data;
        AimanIDB.set('expenses', expensesList);
      }
      if (ordRes && Array.isArray(ordRes.data)) {
        ordersList = ordRes.data;
      }
      if (revRes && Array.isArray(revRes.data)) {
        reviewsList = revRes.data;
      }
      if (stRes && Array.isArray(stRes.data)) {
        stitchingList = stRes.data;
      }

      if (isAdminPanelVisible() && window.AimanStore && typeof window.AimanStore.refreshAdminExtraTabs === 'function') {
        window.AimanStore.refreshAdminExtraTabs();
      }
    } catch (e) {}
  }

  // Lightweight Smart Polling (~200 bytes via /api/sync-meta instead of 5 MB full payload)
  let lastMetaCheckAt = 0;
  let lastStorefrontPollAt = 0;

  async function checkSyncMetaAndPull(opts = {}) {
    if (typeof fetch !== 'function') return;
    const force = Boolean(opts && opts.force);
    const adminOpen = isAdminPanelVisible();
    const includeSales = Boolean((opts && opts.includeSales) || adminOpen);
    if (!force && document.visibilityState === 'hidden') return; // Zero requests on backgrounded tabs
    if (isAdminEditingInput() && !force) return; // Never interrupt while admin is typing!
    const now = Date.now();
    if (!force && now - lastMetaCheckAt < 10000) return; // Debounce rapid focus + visibilitychange bursts
    lastMetaCheckAt = now;
    try {
      const res = await fetch('/api/sync-meta', { cache: 'no-store' });
      if (!res.ok) {
        if (lastSyncMeta.productsKey === null) {
          await Promise.all([fetchLocalApiProducts(), fetchLocalApiSettings()]);
        }
        return;
      }
      const meta = await res.json();
      if (!meta || !meta.success) return;

      const pVer = meta.productsLatestAt ? String(new Date(meta.productsLatestAt).getTime()) : String(meta.productsCount || 0);
      const stVer = meta.settingsLatestAt ? String(new Date(meta.settingsLatestAt).getTime()) : String(meta.settingsCount || 0);
      const pKey = `${meta.productsCount}|${meta.productsLatestAt || ''}`;
      const sKey = `${meta.salesCount}|${meta.salesLatestAt || ''}`;
      const stKey = `${meta.settingsCount}|${meta.settingsLatestAt || ''}`;

      const jobs = [];
      if (lastSyncMeta.productsKey !== pKey || !products.length || (products[0] && !products[0]._lite && !String(products[0].image || '').startsWith('images/'))) {
        jobs.push(fetchLocalApiProducts(pVer, pKey));
      }
      if (includeSales && (force || lastSyncMeta.salesKey !== sKey)) {
        jobs.push(fetchLocalApiSales(sKey));
      }
      if (lastSyncMeta.settingsKey !== stKey) {
        jobs.push(fetchLocalApiSettings(stVer, stKey));
      }
      if (includeSales && (force || lastSyncMeta.expensesCount !== meta.expensesCount || lastSyncMeta.ordersCount !== meta.ordersCount)) {
        lastSyncMeta.expensesCount = meta.expensesCount;
        lastSyncMeta.ordersCount = meta.ordersCount;
        jobs.push(fetchAdminExtras());
      }

      if (jobs.length > 0) {
        await Promise.all(jobs);
      }
    } catch (e) {}
  }

  // Hydrate datasets instantaneously from IndexedDB before checking lightweight sync-meta (~200B)
  async function hydrateFromIndexedDB() {
    try {
      const [idbMeta, idbProds, idbSales, idbHero, idbCats, idbExp] = await Promise.all([
        AimanIDB.get('syncMeta'),
        AimanIDB.get('products'),
        AimanIDB.get('sales'),
        AimanIDB.get('heroSettings'),
        AimanIDB.get('categoryCards'),
        AimanIDB.get('expenses')
      ]);
      const validMeta = Boolean(idbMeta && idbMeta.cacheVer === CACHE_KEY_VERSION);
      if (Array.isArray(idbProds) && idbProds.length > 0 && lastSyncMeta.productsKey === null) {
        products = idbProds;
        if (validMeta && idbMeta.productsKey) lastSyncMeta.productsKey = idbMeta.productsKey;
        renderProducts();
      }
      if (Array.isArray(idbSales) && idbSales.length > 0 && lastSyncMeta.salesKey === null) {
        salesLedger = idbSales;
        if (validMeta && idbMeta.salesKey) lastSyncMeta.salesKey = idbMeta.salesKey;
      }
      const hadSettingsNull = lastSyncMeta.settingsKey === null;
      if (idbHero && typeof idbHero === 'object' && hadSettingsNull) {
        heroSettings = idbHero;
        applyHeroSettings();
      }
      if (Array.isArray(idbCats) && idbCats.length > 0 && hadSettingsNull) {
        categoryCards = idbCats;
        renderCategoryCards();
      }
      if (validMeta && idbMeta.settingsKey && hadSettingsNull && idbHero && Array.isArray(idbCats) && idbCats.length > 0) {
        lastSyncMeta.settingsKey = idbMeta.settingsKey;
      }
      if (Array.isArray(idbExp)) {
        expensesList = idbExp;
        if (validMeta && idbMeta.expensesCount !== undefined) lastSyncMeta.expensesCount = idbMeta.expensesCount;
        if (validMeta && idbMeta.ordersCount !== undefined) lastSyncMeta.ordersCount = idbMeta.ordersCount;
      }
    } catch (e) {}
  }

  // Initial Boot — guaranteed to run even if DOMContentLoaded already fired
  function initStore() {
    lockZeroHorizontalScroll();
    applyHeroSettings();
    renderCategoryCards();
    renderProducts();
    updateHeaderCartBadge();
    startHeroSlider();

    // Instant IDB hydration followed by ~200B sync-meta check (0 MB re-download if unchanged)
    const bootHydrationPromise = hydrateFromIndexedDB();
    bootHydrationPromise.finally(() => {
      checkSyncMetaAndPull();
    });

    // Smart lightweight check when user returns to browser tab
    window.addEventListener('focus', () => bootHydrationPromise.finally(() => checkSyncMetaAndPull()));
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        bootHydrationPromise.finally(() => checkSyncMetaAndPull());
      }
    });

    // Adaptive lightweight check: 25s when Admin panel open, 3 min on visible storefront
    setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      if (isAdminPanelVisible()) {
        checkSyncMetaAndPull();
      } else if (Date.now() - lastStorefrontPollAt >= 180000) {
        lastStorefrontPollAt = Date.now();
        checkSyncMetaAndPull();
      }
    }, 25000);

    // Check URL routing on load (#product-...)
    const initHash = window.location.hash;
    if (initHash && initHash.startsWith('#product-')) {
      const id = initHash.replace('#product-', '');
      window.AimanStore.openProductPage(id, false);
    }

    const sliderEl = document.getElementById('mainHeroSlider');
    if (sliderEl) {
      sliderEl.addEventListener('mouseenter', stopHeroSlider);
      sliderEl.addEventListener('mouseleave', startHeroSlider);

      let touchStartX = 0;
      sliderEl.addEventListener('touchstart', e => {
        touchStartX = e.touches[0].clientX;
        stopHeroSlider();
      }, { passive: true });

      sliderEl.addEventListener('touchend', e => {
        const touchEndX = e.changedTouches[0].clientX;
        const diff = touchStartX - touchEndX;
        if (Math.abs(diff) > 40) {
          if (diff > 0) window.AimanStore.nextSlide();
          else window.AimanStore.prevSlide();
        }
        startHeroSlider();
      }, { passive: true });
    }

    setTimeout(lockZeroHorizontalScroll, 50);
    setTimeout(lockZeroHorizontalScroll, 300);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initStore);
  } else {
    initStore();
  }

})();
