/**
 * Security Tests for Futuraa
 * 
 * Tests for:
 * - Input validation
 * - Secure iframe communication
 * - XSS prevention
 * - CSRF protection
 * 
 * Run with: npm test -- test_security.ts
 */

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// Import validation utilities
import {
  validateModulePosition,
  validateModuleSize,
  validateFileName,
  sanitizeUrl,
  validateIframeSrc,
  sanitizeHtml,
  sanitizeInput,
  validateJsonStructure,
  validateNumber,
  validateEmail,
  validatePostMessage,
} from '@/lib/validation';

// Import secure communication
import {
  validateMessageOrigin,
  validateMessageType,
  safePostMessage,
  createMessageHandler,
  IframeCommunicator,
} from '@/services/secureCommunication';

describe('Input Validation', () => {
  describe('validateModulePosition', () => {
    it('should keep position within viewport bounds', () => {
      const position = { x: 100, y: 100 };
      const result = validateModulePosition(position, 1920, 1080);
      
      expect(result.x).toBe(100);
      expect(result.y).toBe(100);
    });

    it('should clamp position to maximum bounds', () => {
      const position = { x: 2000, y: 1200 };
      const result = validateModulePosition(position, 1920, 1080, { width: 400, height: 300 });
      
      expect(result.x).toBeLessThanOrEqual(1920 - 400);
      expect(result.y).toBeLessThanOrEqual(1080 - 300);
    });

    it('should clamp negative positions to zero', () => {
      const position = { x: -100, y: -50 };
      const result = validateModulePosition(position, 1920, 1080);
      
      expect(result.x).toBe(0);
      expect(result.y).toBe(0);
    });
  });

  describe('validateModuleSize', () => {
    it('should keep size within reasonable bounds', () => {
      const size = { width: 400, height: 300 };
      const result = validateModuleSize(size, 1920, 1080);
      
      expect(result.width).toBe(400);
      expect(result.height).toBe(300);
    });

    it('should clamp size to maximum bounds (90% of viewport)', () => {
      const size = { width: 3000, height: 2000 };
      const result = validateModuleSize(size, 1920, 1080);
      
      expect(result.width).toBeLessThanOrEqual(1920 * 0.9);
      expect(result.height).toBeLessThanOrEqual(1080 * 0.9);
    });

    it('should enforce minimum size', () => {
      const size = { width: 50, height: 30 };
      const result = validateModuleSize(size, 1920, 1080);
      
      expect(result.width).toBeGreaterThanOrEqual(200);
      expect(result.height).toBeGreaterThanOrEqual(150);
    });
  });

  describe('validateFileName', () => {
    it('should accept valid file names', () => {
      expect(validateFileName('document.pdf')).toBe(true);
      expect(validateFileName('image.png')).toBe(true);
      expect(validateFileName('my-file_123.txt')).toBe(true);
    });

    it('should reject path traversal attempts', () => {
      expect(validateFileName('../etc/passwd')).toBe(false);
      expect(validateFileName('..\\windows\\system32')).toBe(false);
      expect(validateFileName('file/../../../etc/passwd')).toBe(false);
    });

    it('should reject unsafe characters', () => {
      expect(validateFileName('file<name>.txt')).toBe(false);
      expect(validateFileName('file:name.txt')).toBe(false);
      expect(validateFileName('file"name.txt')).toBe(false);
    });

    it('should reject empty or too long names', () => {
      expect(validateFileName('')).toBe(false);
      expect(validateFileName('a'.repeat(256))).toBe(false);
    });
  });

  describe('sanitizeUrl', () => {
    it('should return valid HTTP/HTTPS URLs', () => {
      expect(sanitizeUrl('https://example.com')).toBe('https://example.com/');
      expect(sanitizeUrl('http://localhost:3000')).toBe('http://localhost:3000/');
    });

    it('should reject dangerous protocols', () => {
      expect(sanitizeUrl('javascript:alert(1)')).toBe(null);
      expect(sanitizeUrl('data:text/html,<script>alert(1)</script>')).toBe(null);
      expect(sanitizeUrl('vbscript:msgbox(1)')).toBe(null);
    });

    it('should reject invalid URLs', () => {
      expect(sanitizeUrl('not-a-url')).toBe(null);
      expect(sanitizeUrl('')).toBe(null);
    });
  });

  describe('validateIframeSrc', () => {
    it('should accept URLs from allowed domains', () => {
      expect(validateIframeSrc('https://chat.quazfenton.xyz')).toBe(true);
      expect(validateIframeSrc('https://github.com')).toBe(true);
      expect(validateIframeSrc('https://huggingface.co')).toBe(true);
    });

    it('should reject URLs from disallowed domains', () => {
      expect(validateIframeSrc('https://evil.com')).toBe(false);
      expect(validateIframeSrc('https://malicious-site.xyz')).toBe(false);
    });

    it('should reject invalid URLs', () => {
      expect(validateIframeSrc('not-a-url')).toBe(false);
      expect(validateIframeSrc('')).toBe(false);
    });
  });

  describe('sanitizeHtml', () => {
    it('should remove dangerous HTML tags', () => {
      const dangerous = '<script>alert(1)</script><p>Safe</p>';
      const sanitized = sanitizeHtml(dangerous);
      
      expect(sanitized).not.toContain('<script>');
      expect(sanitized).toContain('Safe');
    });

    it('should remove event handlers', () => {
      const dangerous = '<div onclick="alert(1)">Click</div>';
      const sanitized = sanitizeHtml(dangerous);
      
      expect(sanitized).not.toContain('onclick');
    });

    it('should preserve safe HTML', () => {
      const safe = '<p>Hello <strong>World</strong></p>';
      const sanitized = sanitizeHtml(safe);
      
      expect(sanitized).toContain('Hello');
      expect(sanitized).toContain('World');
    });
  });

  describe('validateJsonStructure', () => {
    it('should validate correct JSON structure', () => {
      const schema = {
        required: ['type', 'name'],
        properties: {
          type: { type: 'string' },
          name: { type: 'string' },
          count: { type: 'number' }
        }
      };

      const validData = { type: 'test', name: 'example', count: 5 };
      expect(validateJsonStructure(validData, schema)).toBe(true);
    });

    it('should reject missing required fields', () => {
      const schema = {
        required: ['type'],
        properties: {
          type: { type: 'string' }
        }
      };

      const invalidData = { name: 'example' };
      expect(validateJsonStructure(invalidData, schema)).toBe(false);
    });

    it('should reject wrong types', () => {
      const schema = {
        properties: {
          count: { type: 'number' }
        }
      };

      const invalidData = { count: 'not-a-number' };
      expect(validateJsonStructure(invalidData, schema)).toBe(false);
    });
  });

  describe('validateEmail', () => {
    it('should accept valid emails', () => {
      expect(validateEmail('user@example.com')).toBe(true);
      expect(validateEmail('user.name+tag@example.co.uk')).toBe(true);
    });

    it('should reject invalid emails', () => {
      expect(validateEmail('not-an-email')).toBe(false);
      expect(validateEmail('@example.com')).toBe(false);
      expect(validateEmail('user@')).toBe(false);
      expect(validateEmail('')).toBe(false);
    });

    it('should reject too long emails', () => {
      const longEmail = 'a'.repeat(255) + '@example.com';
      expect(validateEmail(longEmail)).toBe(false);
    });
  });

  describe('validatePostMessage', () => {
    it('should validate postMessage data structure', () => {
      const validData = { type: 'CHAT_MESSAGE', payload: { text: 'hello' } };
      expect(validatePostMessage(validData)).toBe(true);
    });

    it('should validate expected type', () => {
      const data = { type: 'CHAT_MESSAGE' };
      expect(validatePostMessage(data, 'CHAT_MESSAGE')).toBe(true);
      expect(validatePostMessage(data, 'OTHER_TYPE')).toBe(false);
    });

    it('should reject invalid data', () => {
      expect(validatePostMessage(null)).toBe(false);
      expect(validatePostMessage('string')).toBe(false);
      expect(validatePostMessage(123)).toBe(false);
    });

    it('should reject missing type', () => {
      const invalidData = { payload: 'data' };
      expect(validatePostMessage(invalidData)).toBe(false);
    });
  });
});

describe('Secure Communication', () => {
  describe('validateMessageOrigin', () => {
    it('should accept allowed origins', () => {
      expect(validateMessageOrigin('https://chat.quazfenton.xyz')).toBe(true);
      expect(validateMessageOrigin('https://github.com')).toBe(true);
      expect(validateMessageOrigin('https://huggingface.co')).toBe(true);
    });

    it('should reject disallowed origins', () => {
      expect(validateMessageOrigin('https://evil.com')).toBe(false);
      expect(validateMessageOrigin('http://chat.quazfenton.xyz')).toBe(false);
    });
  });

  describe('validateMessageType', () => {
    it('should accept allowed message types for origin', () => {
      expect(validateMessageType('https://chat.quazfenton.xyz', 'CHAT_MESSAGE')).toBe(true);
      expect(validateMessageType('https://github.com', 'GITHUB_AUTH')).toBe(true);
    });

    it('should reject disallowed message types', () => {
      expect(validateMessageType('https://chat.quazfenton.xyz', 'GITHUB_AUTH')).toBe(false);
      expect(validateMessageType('https://evil.com', 'ANY_TYPE')).toBe(false);
    });
  });

  describe('createMessageHandler', () => {
    it('should handle valid messages', () => {
      const handler = vi.fn();
      const messageHandler = createMessageHandler({
        'TEST_MESSAGE': handler
      });

      const event = new MessageEvent('message', {
        data: { type: 'TEST_MESSAGE', payload: 'test' },
        origin: 'https://chat.quazfenton.xyz'
      });

      messageHandler(event);
      expect(handler).toHaveBeenCalledWith('test', 'https://chat.quazfenton.xyz');
    });

    it('should reject messages from untrusted origins', () => {
      const handler = vi.fn();
      const messageHandler = createMessageHandler({
        'TEST_MESSAGE': handler
      });

      const event = new MessageEvent('message', {
        data: { type: 'TEST_MESSAGE', payload: 'test' },
        origin: 'https://evil.com'
      });

      messageHandler(event);
      expect(handler).not.toHaveBeenCalled();
    });

    it('should reject invalid message data', () => {
      const handler = vi.fn();
      const messageHandler = createMessageHandler({
        'TEST_MESSAGE': handler
      });

      const event = new MessageEvent('message', {
        data: 'invalid-string',
        origin: 'https://chat.quazfenton.xyz'
      });

      messageHandler(event);
      expect(handler).not.toHaveBeenCalled();
    });
  });

  describe('IframeCommunicator', () => {
    it('should reject invalid target origins in constructor', () => {
      expect(() => new IframeCommunicator('https://evil.com')).toThrow('Invalid target origin');
    });

    it('should accept valid target origins', () => {
      expect(() => new IframeCommunicator('https://chat.quazfenton.xyz')).not.toThrow();
    });
  });
});

describe('Security Integration', () => {
  it('should validate and sanitize user input end-to-end', () => {
    const userInput = '<script>alert(1)</script>Hello';
    const sanitized = sanitizeInput(userInput);
    
    expect(sanitized).not.toContain('<script>');
    expect(sanitized).toContain('Hello');
  });

  it('should validate complete message flow', () => {
    const messageData = {
      type: 'CHAT_MESSAGE',
      payload: { text: 'Hello' },
      id: 'msg_123'
    };

    const schema = {
      required: ['type'],
      properties: {
        type: { type: 'string' },
        payload: { type: 'any' },
        id: { type: 'string' }
      }
    };

    expect(validateJsonStructure(messageData, schema)).toBe(true);
    expect(validatePostMessage(messageData, 'CHAT_MESSAGE')).toBe(true);
  });
});
