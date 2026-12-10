import dns from 'dns';
if (process.platform === 'win32') {
  try {
    dns.setServers(['8.8.8.8', '1.1.1.1', '8.8.4.4']);
  } catch (e) {}
}

import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { connectMongoDB, getMongoStatus } from './db/mongodb.js';
import {
  Product,
  Order,
  Sale,
  Expense,
  Review,
  Lead,
  BotRule,
  Setting,
  CustomStitching
} from './models/index.js';
import {
  INITIAL_PRODUCTS,
  INITIAL_SALES,
  INITIAL_REVIEWS,
  INITIAL_ORDERS,
  INITIAL_BOT_RULES,
  INITIAL_EXPENSES
} from '../../../packages/mock-data/mock-data.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '../../../');

dotenv.config({ path: path.join(rootDir, '.env') });

// Local JSON persistent database (guarantees data survival across laptop reboots)
const localDataDir = path.join(rootDir, 'data');
const localDbFile = path.join(localDataDir, 'db_store.json');
if (!fs.existsSync(localDataDir)) {
  try { fs.mkdirSync(localDataDir, { recursive: true }); } catch (e) {}
}

export function readLocalDb() {
  try {
    if (fs.existsSync(localDbFile)) {
      return JSON.parse(fs.readFileSync(localDbFile, 'utf8'));
    }
  } catch (e) {
    console.warn('⚠️ Error reading local db:', e.message);
  }
  return { products: [], sales: [], settings: {} };
}

export function writeLocalDb(data) {
  if (process.env.VERCEL) return;
  try {
    fs.writeFileSync(localDbFile, JSON.stringify(data, null, 2), 'utf8');
  } catch (e) {
    console.warn('⚠️ Error writing local db:', e.message);
  }
}

function isMongoReady() {
  return mongoose.connection && mongoose.connection.readyState === 1;
}

function sanitizePayload(obj) {
  if (!obj || typeof obj !== 'object') return {};
  const clean = { ...obj };
  delete clean._id;
  delete clean.__v;
  delete clean.createdAt;
  delete clean.updatedAt;
  return clean;
}

function normalizeSalePayload(raw) {
  const payload = sanitizePayload(raw);
  const qty = Math.max(1, Number(payload.quantity) || 1);

  let unitPrice = 0;
  if (payload.unitPrice !== undefined && payload.unitPrice !== null && payload.unitPrice !== '') {
    unitPrice = Math.max(0, Number(payload.unitPrice) || 0);
  } else if (payload.sellingPrice !== undefined && payload.sellingPrice !== null && payload.sellingPrice !== '') {
    unitPrice = Math.max(0, Number(payload.sellingPrice) || 0);
  } else {
    const revFallback = Number(payload.totalRevenue ?? payload.amount ?? payload.price ?? 0) || 0;
    unitPrice = qty > 0 ? revFallback / qty : revFallback;
  }

  let totalRevenue = unitPrice * qty;
  if (payload.totalRevenue !== undefined && payload.totalRevenue !== null && payload.totalRevenue !== '') {
    totalRevenue = Math.max(0, Number(payload.totalRevenue) || 0);
  } else if (payload.amount !== undefined && payload.amount !== null && payload.amount !== '' && payload.unitPrice === undefined && payload.sellingPrice === undefined) {
    totalRevenue = Math.max(0, Number(payload.amount) || 0);
  }

  let unitCost = 0;
  let totalCost = 0;
  if (payload.unitCost !== undefined && payload.unitCost !== null && payload.unitCost !== '') {
    unitCost = Math.max(0, Number(payload.unitCost) || 0);
    totalCost = (payload.totalCost !== undefined && payload.totalCost !== null && payload.totalCost !== '')
      ? Math.max(0, Number(payload.totalCost) || 0)
      : unitCost * qty;
  } else {
    totalCost = Math.max(0, Number(payload.totalCost ?? payload.costPrice ?? 0) || 0);
    unitCost = qty > 0 ? Math.round(totalCost / qty) : totalCost;
  }

  const netProfit = totalRevenue - totalCost;
  const profitMargin = totalRevenue > 0 ? Number(((netProfit / totalRevenue) * 100).toFixed(1)) : 0;

  return {
    ...payload,
    quantity: qty,
    unitPrice,
    sellingPrice: unitPrice,
    amount: totalRevenue,
    totalRevenue,
    unitCost,
    costPrice: totalCost,
    totalCost,
    netProfit,
    profit: netProfit,
    profitMargin
  };
}

function parseDataImageUrl(str) {
  if (typeof str !== 'string') return null;
  const match = str.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s);
  if (!match) return null;
  try {
    return {
      contentType: match[1],
      buffer: Buffer.from(match[2], 'base64')
    };
  } catch (e) {
    return null;
  }
}

function toProductLite(p, includeGalleryUrls = false) {
  if (!p || typeof p !== 'object') return p;
  const ver = p.updatedAt ? String(new Date(p.updatedAt).getTime()) : '1';
  const pid = encodeURIComponent(String(p.id || p._id || ''));
  const img = (typeof p.image === 'string' && p.image.startsWith('data:image/'))
    ? `/api/media/product/${pid}?slot=main&v=${ver}`
    : (p.image || '');

  const rawGal = Array.isArray(p.gallery) ? p.gallery : (Array.isArray(p.galleryImages) ? p.galleryImages : []);
  const gallery = includeGalleryUrls
    ? rawGal.map((g, idx) => {
        if (typeof g === 'string' && g.startsWith('data:image/')) {
          return `/api/media/product/${pid}?slot=gal${idx}&v=${ver}`;
        }
        return g || '';
      }).filter(Boolean)
    : [];

  return {
    ...p,
    image: img,
    gallery,
    galleryImages: gallery,
    _lite: true,
    _fullLoaded: Boolean(includeGalleryUrls),
    _v: ver
  };
}

const SETTING_IMAGE_FIELDS = ['image', 'desktopImg', 'mobileImg'];

function rewriteSettingImages(obj, key, group, idx, ver) {
  if (!obj || typeof obj !== 'object') return obj;
  const out = { ...obj };
  SETTING_IMAGE_FIELDS.forEach(field => {
    const val = out[field];
    if (typeof val === 'string' && val.startsWith('data:image/')) {
      const slot = group ? `${group}-${idx}-${field}` : `root-${field}`;
      out[field] = `/api/media/setting/${encodeURIComponent(key)}/${slot}?v=${ver}`;
    }
  });
  return out;
}

function toSettingsLite(settingDocs) {
  const map = {};
  (settingDocs || []).forEach(doc => {
    const key = doc.key;
    const ver = doc.updatedAt ? String(new Date(doc.updatedAt).getTime()) : '1';
    const val = doc.value;

    if (Array.isArray(val)) {
      map[key] = val.map((item, idx) => rewriteSettingImages(item, key, 'list', idx, ver));
      return;
    }

    if (val && typeof val === 'object') {
      const cloned = rewriteSettingImages(val, key, '', 0, ver);
      if (Array.isArray(val.bannerSlides)) {
        cloned.bannerSlides = val.bannerSlides.map((s, idx) => rewriteSettingImages(s, key, 'bannerSlides', idx, ver));
      }
      if (Array.isArray(val.slides)) {
        cloned.slides = val.slides.map((s, idx) => rewriteSettingImages(s, key, 'slides', idx, ver));
      }
      map[key] = cloned;
      return;
    }

    map[key] = val;
  });
  return map;
}

async function hydrateProxyMediaOnProductWrite(payload, fallbackId = null) {
  const candidates = [payload.image]
    .concat(Array.isArray(payload.gallery) ? payload.gallery : [])
    .concat(Array.isArray(payload.galleryImages) ? payload.galleryImages : [])
    .filter(u => typeof u === 'string' && u.startsWith('/api/media/product/'));

  if (candidates.length === 0) return payload;

  const sourceIds = new Set();
  if (fallbackId) sourceIds.add(String(fallbackId));
  if (payload.id) sourceIds.add(String(payload.id));
  candidates.forEach(url => {
    const m = url.match(/^\/api\/media\/product\/([^/?#]+)/);
    if (m && m[1]) sourceIds.add(decodeURIComponent(m[1]));
  });

  const docs = await Product.find({ id: { $in: Array.from(sourceIds) } }).lean();
  const docMap = new Map();
  docs.forEach(d => docMap.set(String(d.id), d));
  if (fallbackId && !docMap.has(String(fallbackId)) && mongoose.Types.ObjectId.isValid(fallbackId)) {
    const byObjId = await Product.findById(fallbackId).lean();
    if (byObjId) docMap.set(String(fallbackId), byObjId);
  }

  const resolveUrl = (url, defaultDoc, slotIndexFallback = -1) => {
    if (typeof url !== 'string' || !url.startsWith('/api/media/product/')) return url;
    const pathMatch = url.match(/^\/api\/media\/product\/([^/?#]+)/);
    const srcId = pathMatch && pathMatch[1] ? decodeURIComponent(pathMatch[1]) : null;
    const srcDoc = (srcId && docMap.get(srcId)) || defaultDoc;
    if (!srcDoc) return url;

    const existingGal = Array.isArray(srcDoc.gallery)
      ? srcDoc.gallery
      : (Array.isArray(srcDoc.galleryImages) ? srcDoc.galleryImages : []);
    const slotMatch = url.match(/[?&]slot=([^&]+)/);
    const slot = slotMatch ? slotMatch[1] : 'main';

    if (slot === 'main') return srcDoc.image || url;
    if (slot.startsWith('gal')) {
      const idx = parseInt(slot.slice(3), 10);
      if (!Number.isNaN(idx) && existingGal[idx]) return existingGal[idx];
    }
    if (slotIndexFallback >= 0 && existingGal[slotIndexFallback]) return existingGal[slotIndexFallback];
    return srcDoc.image || url;
  };

  const defaultDoc = docMap.get(String(fallbackId || payload.id || '')) || null;
  const out = { ...payload };
  if (typeof out.image === 'string' && out.image.startsWith('/api/media/product/')) {
    out.image = resolveUrl(out.image, defaultDoc);
  }
  if (Array.isArray(out.gallery)) {
    out.gallery = out.gallery.map((g, i) => resolveUrl(g, defaultDoc, i));
  }
  if (Array.isArray(out.galleryImages)) {
    out.galleryImages = out.galleryImages.map((g, i) => resolveUrl(g, defaultDoc, i));
  }
  return out;
}

function readSettingSlot(val, slot) {
  if (!val || typeof val !== 'object') return null;
  if (slot === 'main') {
    return val.image || val.bannerSlides?.[0]?.desktopImg || val.slides?.[0]?.image || null;
  }
  const rootMatch = String(slot).match(/^root-([a-zA-Z0-9_]+)$/);
  if (rootMatch && val[rootMatch[1]]) return val[rootMatch[1]];

  const groupMatch = String(slot).match(/^(list|bannerSlides|slides)-(\d+)-([a-zA-Z0-9_]+)$/);
  if (groupMatch) {
    const [, group, idxStr, field] = groupMatch;
    const idx = parseInt(idxStr, 10);
    const arr = group === 'list' ? (Array.isArray(val) ? val : null) : val[group];
    if (Array.isArray(arr) && arr[idx] && arr[idx][field]) return arr[idx][field];
  }

  const idx = parseInt(slot, 10);
  if (!Number.isNaN(idx)) {
    if (Array.isArray(val) && val[idx]) return val[idx].image || null;
    if (Array.isArray(val.bannerSlides) && val.bannerSlides[idx]) {
      return val.bannerSlides[idx].desktopImg || val.bannerSlides[idx].image || null;
    }
    if (Array.isArray(val.slides) && val.slides[idx]) return val.slides[idx].image || null;
  }
  return null;
}

function resolveProxyMediaOnSettingWrite(key, value, existingDoc) {
  if (!existingDoc || !existingDoc.value) return value;
  const prev = existingDoc.value;
  const restoreFields = (obj, directObjFallback = null) => {
    if (!obj || typeof obj !== 'object') return obj;
    const out = { ...obj };
    SETTING_IMAGE_FIELDS.forEach(field => {
      const val = out[field];
      if (typeof val === 'string' && val.startsWith(`/api/media/setting/${key}/`)) {
        const suffix = val.slice(`/api/media/setting/${key}/`.length).split('?')[0];
        const restored = readSettingSlot(prev, suffix);
        if (restored) {
          out[field] = restored;
        } else if (directObjFallback && directObjFallback[field]) {
          out[field] = directObjFallback[field];
        }
      }
    });
    return out;
  };

  if (Array.isArray(value)) {
    return value.map((item, idx) => restoreFields(item, Array.isArray(prev) ? prev[idx] : null));
  }
  if (value && typeof value === 'object') {
    const out = restoreFields(value, prev);
    if (Array.isArray(out.bannerSlides)) {
      out.bannerSlides = out.bannerSlides.map((s, idx) => restoreFields(s, prev.bannerSlides?.[idx]));
    }
    if (Array.isArray(out.slides)) {
      out.slides = out.slides.map((s, idx) => restoreFields(s, prev.slides?.[idx]));
    }
    return out;
  }
  return value;
}

const app = express();
const PORT = process.env.PORT || 5000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Smart Cache-Control + Vercel-CDN-Cache-Control: immutable/edge-cached media & versioned reads, no-store on mutations & sync-meta
app.use((req, res, next) => {
  if (req.path.startsWith('/api')) {
    if (req.method === 'GET' && req.path.startsWith('/api/media/')) {
      const policy = req.query.v
        ? 'public, max-age=31536000, s-maxage=31536000, immutable'
        : 'public, max-age=300, s-maxage=3600, stale-while-revalidate=600';
      res.set('Cache-Control', policy);
      res.set('CDN-Cache-Control', policy);
      res.set('Vercel-CDN-Cache-Control', policy);
    } else if (
      req.method === 'GET' &&
      req.query.v &&
      (req.path === '/api/products' || req.path.startsWith('/api/products/') || req.path === '/api/settings')
    ) {
      const policy = 'public, max-age=60, s-maxage=86400, stale-while-revalidate=3600';
      res.set('Cache-Control', policy);
      res.set('CDN-Cache-Control', policy);
      res.set('Vercel-CDN-Cache-Control', policy);
    } else {
      res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.set('Pragma', 'no-cache');
      res.set('Expires', '0');
    }
    console.log(`[API] ${req.method} ${req.path}`);
  }
  next();
});

let lastMongoError = null;

// Database connection middleware for Serverless & Long-running instances
app.use(async (req, res, next) => {
  if (req.path.startsWith('/api')) {
    try {
      await connectMongoDB();
      lastMongoError = null;
    } catch (err) {
      lastMongoError = err.message;
      console.warn('MongoDB connection middleware warning:', err.message);
    }
  }
  next();
});

/* --------------------------------------------------------------------------
   1. System Health & MongoDB Status
   -------------------------------------------------------------------------- */
app.get('/api/health', (req, res) => {
  const status = getMongoStatus();
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    service: 'AIMAN COLLECTION Engine',
    database: 'MongoDB Atlas',
    mongo: status,
    lastError: lastMongoError
  });
});

// Lightweight metadata endpoint for smart cross-device polling (~200 bytes instead of 5 MB)
app.get('/api/sync-meta', async (req, res) => {
  try {
    if (!isMongoReady()) {
      const localData = readLocalDb();
      return res.json({
        success: true,
        source: 'local',
        productsCount: (localData.products || []).length,
        productsLatestAt: null,
        salesCount: (localData.sales || []).length,
        salesLatestAt: null,
        settingsCount: Object.keys(localData.settings || {}).length,
        settingsLatestAt: null,
        ordersCount: 0,
        expensesCount: 0
      });
    }

    const [
      productsCount,
      latestProd,
      salesCount,
      latestSale,
      settingsCount,
      latestSetting,
      ordersCount,
      expensesCount
    ] = await Promise.all([
      Product.countDocuments(),
      Product.findOne().sort({ updatedAt: -1 }).select('updatedAt').lean(),
      Sale.countDocuments(),
      Sale.findOne().sort({ updatedAt: -1 }).select('updatedAt').lean(),
      Setting.countDocuments(),
      Setting.findOne().sort({ updatedAt: -1 }).select('updatedAt').lean(),
      Order.countDocuments(),
      Expense.countDocuments()
    ]);

    res.json({
      success: true,
      source: 'atlas',
      productsCount,
      productsLatestAt: latestProd && latestProd.updatedAt ? new Date(latestProd.updatedAt).toISOString() : null,
      salesCount,
      salesLatestAt: latestSale && latestSale.updatedAt ? new Date(latestSale.updatedAt).toISOString() : null,
      settingsCount,
      settingsLatestAt: latestSetting && latestSetting.updatedAt ? new Date(latestSetting.updatedAt).toISOString() : null,
      ordersCount,
      expensesCount
    });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/* --------------------------------------------------------------------------
   2. Seed Engine (Populate MongoDB Atlas with Initial Catalog if empty)
   -------------------------------------------------------------------------- */
async function autoSeedDatabase() {
  try {
    const productCount = await Product.countDocuments();
    if (productCount === 0) {
      console.log('🌱 [MongoDB] Seeding initial products into MongoDB Atlas...');
      await Product.insertMany(INITIAL_PRODUCTS);
      console.log(`✓ Seeded ${INITIAL_PRODUCTS.length} products`);
    }

    const reviewCount = await Review.countDocuments();
    if (reviewCount === 0) {
      console.log('🌱 [MongoDB] Seeding initial customer reviews...');
      await Review.insertMany(INITIAL_REVIEWS);
      console.log(`✓ Seeded ${INITIAL_REVIEWS.length} reviews`);
    }

    const botCount = await BotRule.countDocuments();
    if (botCount === 0) {
      console.log('🌱 [MongoDB] Seeding initial bot rules...');
      await BotRule.insertMany(INITIAL_BOT_RULES);
      console.log(`✓ Seeded ${INITIAL_BOT_RULES.length} bot rules`);
    }

    const salesCount = await Sale.countDocuments();
    if (salesCount === 0) {
      console.log('🌱 [MongoDB] Seeding initial sales ledger records...');
      await Sale.insertMany(INITIAL_SALES);
      console.log(`✓ Seeded ${INITIAL_SALES.length} sales`);
    }

    const expenseCount = await Expense.countDocuments();
    if (expenseCount === 0) {
      console.log('🌱 [MongoDB] Seeding initial expense ledger records...');
      await Expense.insertMany(INITIAL_EXPENSES);
      console.log(`✓ Seeded ${INITIAL_EXPENSES.length} expenses`);
    }

    const orderCount = await Order.countDocuments();
    if (orderCount === 0 && INITIAL_ORDERS.length > 0) {
      console.log('🌱 [MongoDB] Seeding initial orders...');
      await Order.insertMany(INITIAL_ORDERS);
      console.log(`✓ Seeded ${INITIAL_ORDERS.length} orders`);
    }
  } catch (err) {
    console.error('⚠️ [MongoDB] Auto-seeding warning:', err.message);
  }
}

app.post('/api/seed', async (req, res) => {
  try {
    await autoSeedDatabase();
    res.json({ success: true, message: 'Database seeded successfully' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/* --------------------------------------------------------------------------
   2B. Binary Media Endpoints (Edge-Cached Images -> Eliminates Base64 JSON)
   -------------------------------------------------------------------------- */
function sendImageOrRedirect(res, imgSrc) {
  if (!imgSrc || typeof imgSrc !== 'string') {
    return res.status(404).end();
  }
  if (imgSrc.startsWith('data:image/')) {
    const parsed = parseDataImageUrl(imgSrc);
    if (!parsed) return res.status(404).end();
    res.set('Content-Type', parsed.contentType);
    res.set('Content-Length', String(parsed.buffer.length));
    return res.send(parsed.buffer);
  }
  if (imgSrc.startsWith('/') || imgSrc.startsWith('http') || imgSrc.startsWith('images/')) {
    return res.redirect(imgSrc.startsWith('images/') ? '/' + imgSrc : imgSrc);
  }
  return res.status(404).end();
}

app.get('/api/media/product/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const slot = String(req.query.slot || 'main');
    let prod = null;

    if (isMongoReady()) {
      const projection = slot === 'main' ? { image: 1 } : { image: 1, gallery: 1, galleryImages: 1 };
      prod = await Product.findOne({ id: String(id) }).select(projection).lean();
      if (!prod && mongoose.Types.ObjectId.isValid(id)) {
        prod = await Product.findById(id).select(projection).lean();
      }
    } else if (process.env.VERCEL) {
      return res.status(503).end();
    } else {
      const localData = readLocalDb();
      prod = (localData.products || []).find(p => String(p.id) === String(id)) || null;
    }

    if (!prod) return res.status(404).end();
    let targetImg = prod.image;
    if (slot.startsWith('gal')) {
      const idx = parseInt(slot.slice(3), 10);
      const gal = Array.isArray(prod.gallery) ? prod.gallery : (Array.isArray(prod.galleryImages) ? prod.galleryImages : []);
      targetImg = !Number.isNaN(idx) ? gal[idx] : null;
    }
    return sendImageOrRedirect(res, targetImg);
  } catch (err) {
    res.status(500).end();
  }
});

app.get('/api/media/setting/:key/:slot', async (req, res) => {
  try {
    const { key, slot } = req.params;
    let doc = null;

    if (isMongoReady()) {
      doc = await Setting.findOne({ key: String(key) }).select({ value: 1 }).lean();
    } else if (process.env.VERCEL) {
      return res.status(503).end();
    } else {
      const localData = readLocalDb();
      if (localData.settings && localData.settings[key]) {
        doc = { value: localData.settings[key] };
      }
    }

    const val = doc && doc.value;
    if (!val) return res.status(404).end();

    const targetImg = readSettingSlot(val, slot);
    return sendImageOrRedirect(res, targetImg);
  } catch (err) {
    res.status(500).end();
  }
});

/* --------------------------------------------------------------------------
   3. Products CRUD (Dual-Layer: MongoDB Atlas + Disk db_store.json)
   -------------------------------------------------------------------------- */
app.get('/api/products', async (req, res) => {
  try {
    const { category, search, status, lite } = req.query;
    const isLite = lite === '1';
    let query = {};
    if (category && category !== 'all') query.category = category;
    if (status) query.stockStatus = status;
    if (search) {
      const regex = new RegExp(search, 'i');
      query.$or = [{ name: regex }, { title: regex }, { description: regex }, { fabric: regex }, { badge: regex }];
    }

    if (isMongoReady()) {
      const dbQuery = Product.find(query).sort({ createdAt: -1 });
      if (isLite) dbQuery.select('-gallery -galleryImages');
      const rawProducts = await dbQuery.lean();
      const data = isLite ? rawProducts.map(p => toProductLite(p, false)) : rawProducts;
      return res.json({ success: true, count: data.length, lite: isLite, data });
    }

    if (process.env.VERCEL) {
      return res.status(503).json({ success: false, error: 'Database connection unavailable' });
    }

    const localData = readLocalDb();
    let products = localData.products || [];
    if (category && category !== 'all') {
      products = products.filter(p => p.category === category);
    }
    const data = isLite ? products.map(p => toProductLite(p, false)) : products;
    res.json({ success: true, count: data.length, lite: isLite, data });
  } catch (err) {
    if (process.env.VERCEL) {
      return res.status(500).json({ success: false, error: err.message });
    }
    const localData = readLocalDb();
    const list = localData.products || [];
    res.json({ success: true, count: list.length, data: list });
  }
});

app.get('/api/products/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const isLite = req.query.lite === '1';
    let prod = null;

    if (isMongoReady()) {
      prod = await Product.findOne({ id: String(id) }).lean();
      if (!prod && mongoose.Types.ObjectId.isValid(id)) {
        prod = await Product.findById(id).lean();
      }
      if (!prod) {
        return res.status(404).json({ success: false, error: `Product ${id} not found` });
      }
    } else if (process.env.VERCEL) {
      return res.status(503).json({ success: false, error: 'Database connection unavailable' });
    } else {
      const localData = readLocalDb();
      prod = (localData.products || []).find(p => String(p.id) === String(id)) || null;
      if (!prod) return res.status(404).json({ success: false, error: `Product ${id} not found` });
    }

    res.json({ success: true, data: isLite ? toProductLite(prod, true) : prod });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/products', async (req, res) => {
  try {
    let payload = sanitizePayload(req.body);
    if (!payload.id) payload.id = 'prod-' + Date.now();
    if (!payload.slug && (payload.title || payload.name)) {
      payload.slug = (payload.title || payload.name).toLowerCase().replace(/[^a-z0-9]+/g, '-');
    }
    if (!payload.name && payload.title) payload.name = payload.title;
    if (!payload.title && payload.name) payload.title = payload.name;

    if (payload.stockStatus) {
      payload.isSoldOut = payload.stockStatus === 'sold-out';
      payload.isBooked = payload.stockStatus === 'booked';
      payload.inStock = payload.stockStatus === 'in-stock';
    }

    let productDoc = null;
    if (isMongoReady()) {
      payload = await hydrateProxyMediaOnProductWrite(payload);
      productDoc = await Product.findOneAndUpdate(
        { id: String(payload.id) },
        { $set: payload },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      ).lean();
    } else if (process.env.VERCEL) {
      return res.status(503).json({ success: false, error: 'MongoDB Atlas not connected' });
    }

    // Local disk backup in development only
    if (!process.env.VERCEL) {
      const localData = readLocalDb();
      localData.products = localData.products || [];
      const idx = localData.products.findIndex(p => String(p.id) === String(payload.id));
      if (idx >= 0) {
        localData.products[idx] = { ...localData.products[idx], ...payload };
      } else {
        localData.products.unshift(payload);
      }
      writeLocalDb(localData);
    }

    res.json({ success: true, data: productDoc ? toProductLite(productDoc, true) : payload });
  } catch (err) {
    console.error('POST /api/products error:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

app.put('/api/products/:id', async (req, res) => {
  try {
    const { id } = req.params;
    let cleanBody = sanitizePayload(req.body);
    if (cleanBody.title && !cleanBody.name) cleanBody.name = cleanBody.title;
    if (cleanBody.name && !cleanBody.title) cleanBody.title = cleanBody.name;
    if (cleanBody.stockStatus) {
      cleanBody.isSoldOut = cleanBody.stockStatus === 'sold-out';
      cleanBody.isBooked = cleanBody.stockStatus === 'booked';
      cleanBody.inStock = cleanBody.stockStatus === 'in-stock';
    }

    let updated = null;
    if (isMongoReady()) {
      cleanBody = await hydrateProxyMediaOnProductWrite(cleanBody, id);
      updated = await Product.findOneAndUpdate(
        { id: String(id) },
        { $set: cleanBody },
        { new: true }
      ).lean();
      if (!updated && mongoose.Types.ObjectId.isValid(id)) {
        updated = await Product.findByIdAndUpdate(id, { $set: cleanBody }, { new: true }).lean();
      }
      if (!updated) {
        return res.status(404).json({ success: false, error: `Product ${id} not found` });
      }
    } else if (process.env.VERCEL) {
      return res.status(503).json({ success: false, error: 'MongoDB Atlas not connected' });
    }

    if (!process.env.VERCEL) {
      const localData = readLocalDb();
      localData.products = localData.products || [];
      const idx = localData.products.findIndex(p => String(p.id) === String(id));
      if (idx >= 0) {
        localData.products[idx] = { ...localData.products[idx], ...cleanBody };
        writeLocalDb(localData);
      }
    }

    res.json({ success: true, data: updated ? toProductLite(updated, true) : cleanBody });
  } catch (err) {
    console.error('PUT /api/products/:id error:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/products/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (isMongoReady()) {
      const deleted = await Product.findOneAndDelete({ id: String(id) });
      if (!deleted && mongoose.Types.ObjectId.isValid(id)) {
        await Product.findByIdAndDelete(id);
      }
    } else if (process.env.VERCEL) {
      return res.status(503).json({ success: false, error: 'MongoDB Atlas not connected' });
    }

    if (!process.env.VERCEL) {
      const localData = readLocalDb();
      localData.products = (localData.products || []).filter(p => String(p.id) !== String(id));
      writeLocalDb(localData);
    }

    res.json({ success: true, message: `Product ${id} deleted` });
  } catch (err) {
    console.error('DELETE /api/products/:id error:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

/* --------------------------------------------------------------------------
   Image Upload API (Base64 -> Local Disk File)
   -------------------------------------------------------------------------- */
app.post('/api/upload', (req, res) => {
  try {
    const { image, filename } = req.body;
    if (!image) {
      return res.status(400).json({ success: false, error: 'No image data provided' });
    }

    if (!process.env.VERCEL) {
      try {
        const uploadsDir = path.join(rootDir, 'images', 'uploads');
        if (!fs.existsSync(uploadsDir)) {
          fs.mkdirSync(uploadsDir, { recursive: true });
        }

        // Parse base64
        let buffer;
        let ext = 'jpg';
        const matches = image.match(/^data:([A-Za-z-+\/]+);base64,(.+)$/);
        if (matches && matches.length === 3) {
          buffer = Buffer.from(matches[2], 'base64');
          const mime = matches[1];
          if (mime.includes('png')) ext = 'png';
          else if (mime.includes('webp')) ext = 'webp';
          else if (mime.includes('gif')) ext = 'gif';
        } else {
          buffer = Buffer.from(image, 'base64');
        }

        const cleanName = (filename || 'item')
          .toLowerCase()
          .replace(/[^a-z0-9]/g, '_')
          .substring(0, 25);
        const saveName = `${Date.now()}_${cleanName}.${ext}`;
        const filePath = path.join(uploadsDir, saveName);

        fs.writeFileSync(filePath, buffer);
        const publicUrl = `images/uploads/${saveName}`;

        return res.json({
          success: true,
          url: publicUrl,
          message: 'Image successfully saved to atelier storage'
        });
      } catch (diskErr) {
        console.warn('Disk upload write fallback (using data URL):', diskErr.message);
      }
    }

    // On serverless or read-only disks, return the image data URL
    return res.json({
      success: true,
      url: image,
      message: 'Image prepared as cloud-synced visual'
    });
  } catch (err) {
    console.error('Upload error:', err);
    res.status(500).json({ success: false, error: err.message });
  }
});

/* --------------------------------------------------------------------------
   4. Orders CRUD
   -------------------------------------------------------------------------- */
app.get('/api/orders', async (req, res) => {
  try {
    const orders = await Order.find().sort({ createdAt: -1 });
    res.json({ success: true, count: orders.length, data: orders });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/orders', async (req, res) => {
  try {
    const payload = req.body;
    if (!payload.id) payload.id = 'ord-' + Date.now();
    if (!payload.orderNumber) {
      const year = new Date().getFullYear();
      const rand = Math.floor(1000 + Math.random() * 9000);
      payload.orderNumber = `AC-${year}-${rand}`;
    }

    const newOrder = new Order(payload);
    await newOrder.save();

    // Automatically create a corresponding Sale entry in financial ledger
    try {
      const saleEntry = new Sale({
        id: 'sale-' + Date.now(),
        date: new Date().toISOString().split('T')[0],
        orderNumber: payload.orderNumber,
        customerName: payload.customerName,
        customerPhone: payload.customerPhone,
        customerCity: payload.city || 'Karachi',
        productName: (payload.items && payload.items.length > 0) ? payload.items.map(i => `${i.productName} (x${i.quantity || 1})`).join(', ') : 'Custom Order',
        category: 'Ridas',
        quantity: (payload.items && payload.items.length > 0) ? payload.items.reduce((sum, i) => sum + (i.quantity || 1), 0) : 1,
        unitCost: Math.round(payload.total * 0.45),
        unitPrice: payload.total,
        discount: payload.discount || 0,
        totalRevenue: payload.total,
        totalCost: Math.round(payload.total * 0.45),
        netProfit: Math.round(payload.total * 0.55),
        profitMargin: 55,
        paymentMethod: payload.paymentMethod || 'CASH_ON_DELIVERY',
        status: payload.orderStatus || 'Pending',
        notes: `Auto-logged from order #${payload.orderNumber}`
      });
      await saleEntry.save();
    } catch (saleErr) {
      console.warn('[MongoDB] Sale auto-log warning:', saleErr.message);
    }

    res.json({ success: true, data: newOrder });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.put('/api/orders/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const cleanBody = sanitizePayload(req.body);
    const updated = await Order.findOneAndUpdate({ id }, { $set: cleanBody }, { new: true }).lean();
    if (!updated) return res.status(404).json({ success: false, error: 'Order not found' });
    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/orders/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const filter = {
      $or: [
        { id: String(id) },
        { _id: mongoose.Types.ObjectId.isValid(id) ? new mongoose.Types.ObjectId(id) : null }
      ].filter(f => Object.values(f)[0] !== null)
    };
    await Order.findOneAndDelete(filter);
    res.json({ success: true, message: `Order ${id} deleted` });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/* --------------------------------------------------------------------------
   5. Sales Ledger CRUD (Dual-Layer: MongoDB Atlas + Disk db_store.json)
   -------------------------------------------------------------------------- */
app.get('/api/sales', async (req, res) => {
  try {
    if (isMongoReady()) {
      const sales = await Sale.find().sort({ date: -1, createdAt: -1 }).lean();
      return res.json({ success: true, count: sales.length, data: sales });
    }

    if (process.env.VERCEL) {
      return res.status(503).json({ success: false, error: 'Database connection unavailable' });
    }

    const localData = readLocalDb();
    const sales = localData.sales || [];
    res.json({ success: true, count: sales.length, data: sales });
  } catch (err) {
    if (process.env.VERCEL) {
      return res.status(500).json({ success: false, error: err.message });
    }
    const localData = readLocalDb();
    res.json({ success: true, count: (localData.sales || []).length, data: localData.sales || [] });
  }
});

app.post('/api/sales', async (req, res) => {
  try {
    const payload = normalizeSalePayload(req.body);
    if (!payload.id) payload.id = 'sale-' + Date.now();
    if (!payload.date) payload.date = new Date().toISOString().split('T')[0];

    let saleDoc = null;
    if (isMongoReady()) {
      saleDoc = await Sale.findOneAndUpdate(
        { id: String(payload.id) },
        { $set: payload },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      ).lean();
    } else if (process.env.VERCEL) {
      return res.status(503).json({ success: false, error: 'MongoDB Atlas not connected' });
    }

    if (!process.env.VERCEL) {
      const localData = readLocalDb();
      localData.sales = localData.sales || [];
      const idx = localData.sales.findIndex(s => String(s.id) === String(payload.id));
      if (idx >= 0) {
        localData.sales[idx] = { ...localData.sales[idx], ...payload };
      } else {
        localData.sales.unshift(payload);
      }
      writeLocalDb(localData);
    }

    res.json({ success: true, data: saleDoc || payload });
  } catch (err) {
    console.error('POST /api/sales error:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

app.put('/api/sales/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const raw = sanitizePayload(req.body);
    const hasPricingChange = ['quantity', 'unitPrice', 'sellingPrice', 'amount', 'totalRevenue', 'unitCost', 'costPrice', 'totalCost']
      .some(k => raw[k] !== undefined);
    const updateData = hasPricingChange ? normalizeSalePayload({ ...raw, id }) : raw;

    let updated = null;
    if (isMongoReady()) {
      const filter = {
        $or: [
          { id: String(id) },
          { _id: mongoose.Types.ObjectId.isValid(id) ? new mongoose.Types.ObjectId(id) : null }
        ].filter(f => Object.values(f)[0] !== null)
      };
      updated = await Sale.findOneAndUpdate(filter, { $set: updateData }, { new: true }).lean();
      if (!updated) {
        return res.status(404).json({ success: false, error: `Sale ${id} not found` });
      }
    } else if (process.env.VERCEL) {
      return res.status(503).json({ success: false, error: 'MongoDB Atlas not connected' });
    }

    if (!process.env.VERCEL) {
      const localData = readLocalDb();
      localData.sales = localData.sales || [];
      const idx = localData.sales.findIndex(s => String(s.id) === String(id));
      if (idx >= 0) {
        localData.sales[idx] = { ...localData.sales[idx], ...updateData };
        writeLocalDb(localData);
      }
    }

    res.json({ success: true, data: updated || updateData });
  } catch (err) {
    console.error('PUT /api/sales/:id error:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

// Bulk clear endpoint MUST appear before /api/sales/:id
app.delete('/api/sales/clear-all', async (req, res) => {
  try {
    if (isMongoReady()) {
      await Sale.deleteMany({});
    } else if (process.env.VERCEL) {
      return res.status(503).json({ success: false, error: 'MongoDB Atlas not connected' });
    }

    if (!process.env.VERCEL) {
      const localData = readLocalDb();
      localData.sales = [];
      writeLocalDb(localData);
    }

    res.json({ success: true, message: 'All sales cleared' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/sales/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (isMongoReady()) {
      const filter = {
        $or: [
          { id: String(id) },
          { _id: mongoose.Types.ObjectId.isValid(id) ? new mongoose.Types.ObjectId(id) : null }
        ].filter(f => Object.values(f)[0] !== null)
      };
      await Sale.findOneAndDelete(filter);
    } else if (process.env.VERCEL) {
      return res.status(503).json({ success: false, error: 'MongoDB Atlas not connected' });
    }

    if (!process.env.VERCEL) {
      const localData = readLocalDb();
      localData.sales = (localData.sales || []).filter(s => String(s.id) !== String(id));
      writeLocalDb(localData);
    }

    res.json({ success: true, message: `Sale ${id} deleted` });
  } catch (err) {
    console.error('DELETE /api/sales/:id error:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

/* --------------------------------------------------------------------------
   6. Expenses CRUD
   -------------------------------------------------------------------------- */
app.get('/api/expenses', async (req, res) => {
  try {
    const expenses = await Expense.find().sort({ date: -1, createdAt: -1 }).lean();
    res.json({ success: true, count: expenses.length, data: expenses });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/expenses', async (req, res) => {
  try {
    const payload = sanitizePayload(req.body);
    if (!payload.id) payload.id = 'exp-' + Date.now();
    if (!payload.date) payload.date = new Date().toISOString().split('T')[0];
    payload.amount = Math.max(0, Number(payload.amount) || 0);
    const expense = await Expense.findOneAndUpdate(
      { id: String(payload.id) },
      { $set: payload },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();
    res.json({ success: true, data: expense });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.put('/api/expenses/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const cleanBody = sanitizePayload(req.body);
    if (cleanBody.amount !== undefined) cleanBody.amount = Math.max(0, Number(cleanBody.amount) || 0);
    const updated = await Expense.findOneAndUpdate({ id: String(id) }, { $set: cleanBody }, { new: true }).lean();
    if (!updated) return res.status(404).json({ success: false, error: 'Expense not found' });
    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/expenses/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const filter = {
      $or: [
        { id: String(id) },
        { _id: mongoose.Types.ObjectId.isValid(id) ? new mongoose.Types.ObjectId(id) : null }
      ].filter(f => Object.values(f)[0] !== null)
    };
    await Expense.findOneAndDelete(filter);
    res.json({ success: true, message: `Expense ${id} deleted` });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/* --------------------------------------------------------------------------
   7. Reviews CRUD
   -------------------------------------------------------------------------- */
app.get('/api/reviews', async (req, res) => {
  try {
    const reviews = await Review.find().sort({ createdAt: -1 }).lean();
    res.json({ success: true, count: reviews.length, data: reviews });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/reviews', async (req, res) => {
  try {
    const payload = sanitizePayload(req.body);
    if (!payload.id) payload.id = 'rev-' + Date.now();
    const review = await Review.findOneAndUpdate(
      { id: String(payload.id) },
      { $set: payload },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();
    res.json({ success: true, data: review });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/reviews/:id/like', async (req, res) => {
  try {
    const { id } = req.params;
    const updated = await Review.findOneAndUpdate(
      { id: String(id) },
      { $inc: { likesCount: 1 } },
      { new: true }
    ).lean();
    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/reviews/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await Review.findOneAndDelete({ id: String(id) });
    res.json({ success: true, message: `Review ${id} deleted` });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/* --------------------------------------------------------------------------
   8. Leads & Inquiries
   -------------------------------------------------------------------------- */
app.get('/api/leads', async (req, res) => {
  try {
    const leads = await Lead.find().sort({ createdAt: -1 }).lean();
    res.json({ success: true, count: leads.length, data: leads });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/leads', async (req, res) => {
  try {
    const payload = sanitizePayload(req.body);
    if (!payload.id) payload.id = 'lead-' + Date.now();
    const lead = await Lead.findOneAndUpdate(
      { id: String(payload.id) },
      { $set: payload },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();
    res.json({ success: true, data: lead });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/leads/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await Lead.findOneAndDelete({ id: String(id) });
    res.json({ success: true, message: `Lead ${id} deleted` });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/* --------------------------------------------------------------------------
   9. Bot Rules CRUD
   -------------------------------------------------------------------------- */
app.get('/api/bot-rules', async (req, res) => {
  try {
    const rules = await BotRule.find().sort({ priority: -1 }).lean();
    res.json({ success: true, count: rules.length, data: rules });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.post('/api/bot-rules', async (req, res) => {
  try {
    const payload = sanitizePayload(req.body);
    if (!payload.id) payload.id = 'rule-' + Date.now();
    const rule = await BotRule.findOneAndUpdate(
      { id: String(payload.id) },
      { $set: payload },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();
    res.json({ success: true, data: rule });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/bot-rules/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await BotRule.findOneAndDelete({ id: String(id) });
    res.json({ success: true, message: `Rule ${id} deleted` });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/* --------------------------------------------------------------------------
   10. Settings & Frontend Customization (Dual-Layer: MongoDB Atlas + Disk db_store.json)
   -------------------------------------------------------------------------- */
app.get('/api/settings', async (req, res) => {
  try {
    const isLite = req.query.lite === '1';
    if (isMongoReady()) {
      const settings = await Setting.find().lean();
      if (isLite) {
        return res.json({ success: true, lite: true, data: toSettingsLite(settings) });
      }
      const map = {};
      settings.forEach(s => { map[s.key] = s.value; });
      return res.json({ success: true, data: map });
    }

    if (process.env.VERCEL) {
      return res.status(503).json({ success: false, error: 'Database connection unavailable' });
    }

    const localData = readLocalDb();
    const rawSettings = localData.settings || {};
    if (isLite) {
      const docs = Object.keys(rawSettings).map(k => ({ key: k, value: rawSettings[k] }));
      return res.json({ success: true, lite: true, data: toSettingsLite(docs) });
    }
    res.json({ success: true, data: rawSettings });
  } catch (err) {
    if (process.env.VERCEL) {
      return res.status(500).json({ success: false, error: err.message });
    }
    const localData = readLocalDb();
    res.json({ success: true, data: localData.settings || {} });
  }
});

app.post('/api/settings', async (req, res) => {
  try {
    let { key, value } = req.body;
    if (!key) return res.status(400).json({ success: false, error: 'Setting key is required' });

    let setting = null;
    if (isMongoReady()) {
      const existingDoc = await Setting.findOne({ key: String(key) }).lean();
      value = resolveProxyMediaOnSettingWrite(String(key), value, existingDoc);
      setting = await Setting.findOneAndUpdate(
        { key: String(key) },
        { $set: { key: String(key), value } },
        { upsert: true, new: true }
      ).lean();
    } else if (process.env.VERCEL) {
      return res.status(503).json({ success: false, error: 'MongoDB Atlas not connected' });
    }

    if (!process.env.VERCEL) {
      const localData = readLocalDb();
      localData.settings = localData.settings || {};
      localData.settings[key] = value;
      writeLocalDb(localData);
    }

    res.json({ success: true, data: setting || { key, value } });
  } catch (err) {
    console.error('POST /api/settings error:', err.message);
    res.status(500).json({ success: false, error: err.message });
  }
});

/* --------------------------------------------------------------------------
   11. Custom Stitching Inquiries
   -------------------------------------------------------------------------- */
app.post('/api/custom-stitching', async (req, res) => {
  try {
    const payload = sanitizePayload(req.body);
    if (!payload.id) payload.id = 'stitch-' + Date.now();
    const inquiry = new CustomStitching(payload);
    await inquiry.save();
    res.json({ success: true, data: inquiry });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.get('/api/custom-stitching', async (req, res) => {
  try {
    const items = await CustomStitching.find().sort({ createdAt: -1 }).lean();
    res.json({ success: true, count: items.length, data: items });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.put('/api/custom-stitching/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const cleanBody = sanitizePayload(req.body);
    const updated = await CustomStitching.findOneAndUpdate({ id: String(id) }, { $set: cleanBody }, { new: true }).lean();
    if (!updated) return res.status(404).json({ success: false, error: 'Inquiry not found' });
    res.json({ success: true, data: updated });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

app.delete('/api/custom-stitching/:id', async (req, res) => {
  try {
    const { id } = req.params;
    await CustomStitching.findOneAndDelete({ id: String(id) });
    res.json({ success: true, message: `Inquiry ${id} deleted` });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

/* --------------------------------------------------------------------------
   12. Serve Static Frontend Files
   -------------------------------------------------------------------------- */
app.use(express.static(rootDir));

app.use((req, res) => {
  if (req.path.startsWith('/api')) {
    return res.status(404).json({ success: false, error: 'Endpoint not found' });
  }
  const indexFile = path.join(rootDir, 'index.html');
  if (!fs.existsSync(indexFile)) {
    return res.status(404).send('Frontend assets are served via static CDN output.');
  }
  res.sendFile(indexFile, err => {
    if (err && !res.headersSent) {
      res.status(err.statusCode || 404).end();
    }
  });
});

/* --------------------------------------------------------------------------
   13. Start Server & Connect Database
   -------------------------------------------------------------------------- */
async function startServer() {
  const server = app.listen(PORT, () => {
    console.log(`\n========================================================`);
    console.log(`🚀 AIMAN COLLECTION — Server Running on Port ${PORT}`);
    console.log(`🌐 Storefront: http://localhost:${PORT}`);
    console.log(`📊 API Health: http://localhost:${PORT}/api/health`);
    console.log(`========================================================\n`);
  });

  // Connect MongoDB Atlas in background
  connectMongoDB()
    .then(async () => {
      console.log(`🟢 [Database] MongoDB Atlas Connected successfully!`);
      await autoSeedDatabase();
    })
    .catch((err) => {
      console.warn('⚠️ [Database] MongoDB connection error:', err.message);
      console.log(`ℹ️ [Database] App running with Local Storage and Firebase fallback.`);
    });
}

if (!process.env.VERCEL) {
  startServer();
} else {
  connectMongoDB().catch(err => console.warn('⚠️ [Serverless] Mongo error:', err.message));
}

export default app;
