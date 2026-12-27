import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { studentRouter } from './src/server/routes-student.ts';
import { tutorRouter } from './src/server/routes-tutor.ts';
import { testsRouter } from './src/server/routes-tests.ts';
import { integrationRouter } from './src/server/routes-parent-tg-pay.ts';
import { adminRouter } from './src/server/routes-admin.ts';

const app = express();
const PORT = Number(process.env['PORT'] || 3000);
const isProduction = process.env['NODE_ENV'] === 'production';

// Trust reverse proxy for rate limiting & protocol headers
app.set('trust proxy', 1);

// Secure HTTP headers (avoiding X-Frame-Options so AI Studio preview iframe works seamlessly)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// Bounded body parsers (supports optional base64 image upload to AI tutor)
app.use(express.json({ limit: '6mb' }));
app.use(express.urlencoded({ extended: true, limit: '2mb' }));

// Simple in-memory rate limiter for API routes (protects against bursts)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
app.use('/api', (req, res, next) => {
  const key = req.ip || 'unknown';
  const now = Date.now();
  const bucket = rateBuckets.get(key);
  if (!bucket || now > bucket.resetAt) {
    rateBuckets.set(key, { count: 1, resetAt: now + 60_000 });
    next();
    return;
  }
  bucket.count += 1;
  if (bucket.count > 120) {
    res.status(429).json({ error: 'Juda ko‘p so‘rov yuborildi. Bir daqiqadan so‘ng urinib ko‘ring.' });
    return;
  }
  next();
});

// Health endpoint
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'bilim-ai' });
});

// Mount API routers
app.use('/api', studentRouter);
app.use('/api', tutorRouter);
app.use('/api', testsRouter);
app.use('/api', integrationRouter);
app.use('/api', adminRouter);

// Clean JSON 404 for unknown API paths
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

async function startServer() {
  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`BILIM AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
