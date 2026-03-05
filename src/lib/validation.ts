/**
 * Input Validation Utilities for Futuraa
 * Provides comprehensive input validation and sanitization
 */

/**
 * Validates module position to ensure it's within viewport bounds
 */
export const validateModulePosition = (
  position: { x: number; y: number },
  windowWidth: number,
  windowHeight: number,
  minSize: { width: number; height: number } = { width: 100, height: 100 }
): { x: number; y: number } => {
  const maxX = windowWidth - minSize.width;
  const maxY = windowHeight - minSize.height;

  return {
    x: Math.max(0, Math.min(position.x, maxX)),
    y: Math.max(0, Math.min(position.y, maxY)),
  };
};

/**
 * Validates module size to ensure it's within reasonable bounds
 */
export const validateModuleSize = (
  size: { width: number; height: number },
  windowWidth: number,
  windowHeight: number
): { width: number; height: number } => {
  const maxWidth = windowWidth * 0.9;
  const maxHeight = windowHeight * 0.9;
  const minWidth = 200;
  const minHeight = 150;

  return {
    width: Math.max(minWidth, Math.min(size.width, maxWidth)),
    height: Math.max(minHeight, Math.min(size.height, maxHeight)),
  };
};

/**
 * Validates file name to prevent path traversal and unsafe characters
 */
export const validateFileName = (fileName: string): boolean => {
  if (!fileName || fileName.length === 0) return false;
  if (fileName.length > 255) return false;

  // Prevent path traversal and unsafe characters
  const unsafePattern = /(\.\.\/|\/\.\.|<|>|\*|\?|:|"|\||\\\\)/;
  return !unsafePattern.test(fileName);
};

/**
 * Sanitizes URL to prevent XSS and injection attacks
 */
export const sanitizeUrl = (url: string): string | null => {
  try {
    const parsedUrl = new URL(url);
    const allowedProtocols = ['http:', 'https:'];

    if (!allowedProtocols.includes(parsedUrl.protocol)) {
      return null;
    }

    return parsedUrl.toString();
  } catch {
    return null;
  }
};

/**
 * Validates iframe source URL against allowed domains
 */
export const validateIframeSrc = (
  src: string,
  allowedDomains: string[] = [
    'chat.quazfenton.xyz',
    'github.com',
    'huggingface.co',
    'quazfenton.github.io'
  ]
): boolean => {
  try {
    const url = new URL(src);
    return allowedDomains.some(domain =>
      url.hostname === domain || url.hostname.endsWith(`.${domain}`)
    );
  } catch {
    return false;
  }
};

/**
 * Sanitizes HTML content to prevent XSS
 */
export const sanitizeHtml = (html: string): string => {
  const tempDiv = document.createElement('div');
  tempDiv.innerHTML = html;

  // Remove script tags
  const scripts = tempDiv.getElementsByTagName('script');
  for (let i = scripts.length - 1; i >= 0; i--) {
    scripts[i].remove();
  }

  // Remove event handlers
  const allElements = tempDiv.querySelectorAll('*');
  allElements.forEach(el => {
    Array.from(el.attributes).forEach(attr => {
      if (attr.name.startsWith('on')) {
        el.removeAttribute(attr.name);
      }
    });
  });

  return tempDiv.innerHTML;
};

/**
 * Sanitizes user input by removing potentially dangerous characters
 */
export const sanitizeInput = (input: string): string => {
  return input
    .replace(/[<>]/g, '') // Remove < and >
    .replace(/javascript:/gi, '') // Remove javascript: protocol
    .replace(/data:/gi, '') // Remove data: protocol
    .trim();
};

/**
 * Validates JSON structure against a schema
 */
export const validateJsonStructure = (data: unknown, schema: {
  required?: string[];
  properties: Record<string, { type: string }>;
}): boolean => {
  if (typeof data !== 'object' || data === null) return false;

  const obj = data as Record<string, unknown>;

  // Check required fields
  if (schema.required) {
    for (const field of schema.required) {
      if (!(field in obj)) {
        return false;
      }
    }
  }

  // Check property types
  for (const [key, value] of Object.entries(obj)) {
    const expectedType = schema.properties[key]?.type;
    if (expectedType && expectedType !== 'any') {
      const actualType = Array.isArray(value) ? 'array' : typeof value;
      if (actualType !== expectedType) {
        return false;
      }
    }
  }

  return true;
};

/**
 * Validates number is within range
 */
export const validateNumber = (
  value: unknown,
  min: number = -Infinity,
  max: number = Infinity
): value is number => {
  if (typeof value !== 'number' || isNaN(value)) return false;
  return value >= min && value <= max;
};

/**
 * Validates email format
 */
export const validateEmail = (email: string): boolean => {
  if (!email || email.length > 254) return false;
  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  return emailPattern.test(email);
};

/**
 * Validates postMessage data structure
 */
export const validatePostMessage = (data: unknown, expectedType?: string): boolean => {
  if (typeof data !== 'object' || data === null) return false;
  
  const messageData = data as { type?: string; payload?: unknown };
  
  if (!messageData.type || typeof messageData.type !== 'string') return false;
  if (expectedType && messageData.type !== expectedType) return false;
  
  return true;
};

/**
 * Validates file size is within limits
 */
export const validateFileSize = (
  fileSizeBytes: number,
  maxSizeMB: number
): boolean => {
  const maxSizeBytes = maxSizeMB * 1024 * 1024;
  return fileSizeBytes <= maxSizeBytes;
};

/**
 * Creates a safe console proxy for code execution
 */
export const createSafeConsoleProxy = (
  onLog: (type: string, message: string) => void
) => {
  return {
    log: (...args: unknown[]) => {
      onLog('log', args.map(String).join(' '));
    },
    error: (...args: unknown[]) => {
      onLog('error', args.map(String).join(' '));
    },
    warn: (...args: unknown[]) => {
      onLog('warn', args.map(String).join(' '));
    },
    info: (...args: unknown[]) => {
      onLog('info', args.map(String).join(' '));
    },
    debug: (...args: unknown[]) => {
      onLog('debug', args.map(String).join(' '));
    },
    table: (data: unknown) => {
      onLog('info', JSON.stringify(data, null, 2));
    },
  };
};
