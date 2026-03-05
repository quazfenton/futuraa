import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Set NODE_ENV in the environment
const isProduction = process.env.NODE_ENV === 'production' || !process.env.VITE_DEV_SERVER_URL;

// Rate limiter configuration
const createRateLimiter = () => rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per windowMs
  message: {
    error: 'Too many requests',
    message: 'You have exceeded the rate limit. Please try again later.',
    retryAfter: '900 seconds'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

// Stricter rate limiter for API endpoints
const createApiRateLimiter = () => rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 50, // Limit each IP to 50 requests per windowMs for API
  message: {
    error: 'Too many API requests',
    message: 'API rate limit exceeded. Please try again later.',
    retryAfter: '900 seconds'
  },
  standardHeaders: true,
  legacyHeaders: false,
});

async function createApp() {
  const app = express();

  // Trust proxy for proper IP detection behind reverse proxies
  app.set('trust proxy', 1);

  // Security middleware - Helmet for comprehensive security headers
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'", "https://*.googleapis.com"],
        styleSrc: ["'self'", "'unsafe-inline'", "https://*.googleapis.com"],
        imgSrc: ["'self'", "data:", "https:", "blob:"],
        fontSrc: ["'self'", "https:", "data:"],
        connectSrc: ["'self'", "https://api.github.com", "https://huggingface.co", "https://chat.quazfenton.xyz"],
        frameSrc: ["'self'", "https://chat.quazfenton.xyz", "https://*.github.com", "https://*.huggingface.co", "https://quazfenton.github.io"],
        frameAncestors: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: [],
      },
    },
    crossOriginEmbedderPolicy: true,
    crossOriginOpenerPolicy: true,
    crossOriginResourcePolicy: { policy: "same-site" },
    dnsPrefetchControl: { allow: false },
    frameguard: { action: 'deny' },
    hidePoweredBy: true,
    hsts: {
      maxAge: 31536000,
      includeSubDomains: true,
      preload: true
    },
    ieNoOpen: true,
    noSniff: true,
    originAgentCluster: true,
    permittedCrossDomainPolicies: { permittedPolicies: "none" },
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    xssFilter: true
  }));

  // Additional manual CSP enhancements
  app.use((req, res, next) => {
    // Add reporting URI if configured
    const cspReportUri = process.env.CSP_REPORT_URI;
    if (cspReportUri) {
      res.setHeader('Content-Security-Policy-Report-Only', 
        `default-src 'self'; report-uri ${cspReportUri}`);
    }
    next();
  });

  // Apply rate limiting to all routes
  app.use(createRateLimiter());

  // Parse JSON bodies with size limit
  app.use(express.json({ limit: '10mb' }));
  app.use(express.urlencoded({ extended: true, limit: '10mb' }));

  // Security logging middleware
  app.use((req, res, next) => {
    const logEntry = {
      timestamp: new Date().toISOString(),
      method: req.method,
      path: req.path,
      ip: req.ip,
      userAgent: req.get('user-agent'),
      referrer: req.get('referrer')
    };
    
    // Log suspicious requests
    if (req.path.includes('../') || req.path.includes('..\\')) {
      console.warn('SECURITY: Potential path traversal attempt', logEntry);
    }
    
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
