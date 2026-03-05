import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Set NODE_ENV in the environment
const isProduction = process.env.NODE_ENV === 'production' || !process.env.VITE_DEV_SERVER_URL;

async function createApp() {
  const app = express();

  // Security middleware - Add comprehensive Content Security Policy headers
  app.use((req, res, next) => {
    // Define allowed domains for different resource types
    const allowedDomains = [
      "'self'",
      'https://chat.quazfenton.xyz',
      'https://*.github.com',
      'https://*.githubusercontent.com',
      'https://*.huggingface.co',
      'https://quazfenton.github.io',
    ].join(' ');

    const cspDirectives = [
      `default-src 'self'`,
      `frame-src ${allowedDomains}`,
      `script-src 'self' 'unsafe-inline' https://*.googleapis.com`,
      `style-src 'self' 'unsafe-inline' https://*.googleapis.com`,
      `img-src 'self' data: https: blob:`,
      `font-src 'self' https: data:`,
      `connect-src 'self' https://api.github.com https://huggingface.co https://chat.quazfenton.xyz`,
      `frame-ancestors 'none'`, // Prevent clickjacking
      `base-uri 'self'`,
      `form-action 'self'`,
      `upgrade-insecure-requests`,
    ];

    res.setHeader('Content-Security-Policy', cspDirectives.join('; '));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');

    next();
  });

  // Health check endpoint
  app.get('/health', (req, res) => {
    res.json({ status: 'healthy', timestamp: new Date().toISOString() });
  });

  if (!isProduction) {
    // In development: use Vite's middleware
    try {
      const { createServer } = await import('vite');
      const vite = await createServer({
        server: { middlewareMode: true },
      });
      app.use(vite.middlewares);
    } catch (error) {
      console.error('Error importing Vite (this is expected in production):', error.message);
      // If in development but Vite can't be imported, just serve static files for now
      app.use(express.static(path.resolve(__dirname, 'dist')));
      app.get('*', (req, res) => {
        res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
      });
    }
  } else {
    // In production: serve the built assets
    app.use(express.static(path.resolve(__dirname, 'dist')));

    // Handle client-side routing
    app.get('*', (req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  const port = parseInt(process.env.PORT || '8080');

  // Start the server and return it for error handling
  const server = app.listen(port, () => {
    console.log(`Server running on port ${port}`);
    console.log(`Environment: ${isProduction ? 'production' : 'development'}`);
  });

  // Handle potential server errors
  server.on('error', (err) => {
    console.error('Server error:', err);
    process.exit(1);
  });

  // Graceful shutdown
  const gracefulShutdown = (signal) => {
    console.log(`\n${signal} received. Shutting down gracefully...`);
    server.close(() => {
      console.log('HTTP server closed.');
      process.exit(0);
    });

    // Force close after 10 seconds
    setTimeout(() => {
      console.error('Forcing shutdown...');
      process.exit(1);
    }, 10000);
  };

  process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
  process.on('SIGINT', () => gracefulShutdown('SIGINT'));

  return server;
}

// Execute the function and handle potential errors
createApp().catch((err) => {
  console.error('Failed to start application:', err);
  process.exit(1);
});
