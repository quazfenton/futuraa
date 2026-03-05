/**
 * Secure Communication Service for Futuraa
 * 
 * Provides safe cross-origin communication with iframes
 * Implements message validation and origin checking
 */

import { validateJsonStructure, validatePostMessage } from '../lib/validation';

interface MessageData {
  type: string;
  payload?: unknown;
  id?: string;
  timestamp?: number;
}

interface AllowedOrigin {
  domain: string;
  allowedMessageTypes: string[];
}

// Define allowed origins and their permitted message types
const ALLOWED_ORIGINS: AllowedOrigin[] = [
  {
    domain: 'chat.quazfenton.xyz',
    allowedMessageTypes: ['CHAT_MESSAGE', 'CHAT_READY', 'CHAT_ERROR']
  },
  {
    domain: 'github.com',
    allowedMessageTypes: ['GITHUB_AUTH', 'GITHUB_DATA']
  },
  {
    domain: 'huggingface.co',
    allowedMessageTypes: ['HF_MODEL', 'HF_DATA']
  },
  {
    domain: 'quazfenton.github.io',
    allowedMessageTypes: ['CUSTOM_EVENT']
  }
];

/**
 * Validates the origin of a postMessage
 */
export const validateMessageOrigin = (origin: string): boolean => {
  return ALLOWED_ORIGINS.some(allowed => {
    return origin === `https://${allowed.domain}` || 
           origin.endsWith(`.${allowed.domain}`);
  });
};

/**
 * Validates message type for a given origin
 */
export const validateMessageType = (origin: string, messageType: string): boolean => {
  const allowedOrigin = ALLOWED_ORIGINS.find(allowed => {
    return origin === `https://${allowed.domain}` || 
           origin.endsWith(`.${allowed.domain}`);
  });

  if (!allowedOrigin) return false;
  
  return allowedOrigin.allowedMessageTypes.includes(messageType);
};

/**
 * Safe postMessage wrapper with validation
 */
export const safePostMessage = (
  iframe: HTMLIFrameElement,
  message: MessageData,
  targetOrigin: string
): boolean => {
  try {
    // Validate origin
    if (!validateMessageOrigin(targetOrigin)) {
      console.error('Invalid target origin:', targetOrigin);
      return false;
    }

    // Validate message structure
    const schema = {
      required: ['type'],
      properties: {
        type: { type: 'string' },
        payload: { type: 'any' },
        id: { type: 'string' },
        timestamp: { type: 'number' }
      }
    };

    if (!validateJsonStructure(message, schema)) {
      console.error('Invalid message structure');
      return false;
    }

    // Add timestamp if not present
    const enrichedMessage = {
      ...message,
      timestamp: message.timestamp || Date.now()
    };

    // Send message
    iframe.contentWindow?.postMessage(enrichedMessage, targetOrigin);
    return true;
  } catch (error) {
    console.error('Error sending postMessage:', error);
    return false;
  }
};

/**
 * Creates a message handler with validation
 */
export const createMessageHandler = (
  handlers: Record<string, (data: unknown, origin: string) => void>
) => {
  return (event: MessageEvent) => {
    const { origin, data } = event;

    // Validate origin
    if (!validateMessageOrigin(origin)) {
      console.warn('Received message from untrusted origin:', origin);
      return;
    }

    // Validate data is an object
    if (typeof data !== 'object' || data === null) {
      console.warn('Invalid message data:', data);
      return;
    }

    const messageData = data as MessageData;

    // Validate message type
    if (!messageData.type || typeof messageData.type !== 'string') {
      console.warn('Invalid message type:', messageData);
      return;
    }

    if (!validateMessageType(origin, messageData.type)) {
      console.warn('Unauthorized message type:', messageData.type, 'from:', origin);
      return;
    }

    // Call appropriate handler
    const handler = handlers[messageData.type];
    if (handler) {
      try {
        handler(messageData.payload, origin);
      } catch (error) {
        console.error('Error in message handler:', error);
      }
    }
  };
};

/**
 * Sets up secure iframe communication
 */
export class IframeCommunicator {
  private iframe: HTMLIFrameElement | null = null;
  private targetOrigin: string;
  private messageHandler: ReturnType<typeof createMessageHandler> | null = null;
  private pendingRequests: Map<string, {
    resolve: (data: unknown) => void;
    reject: (error: Error) => void;
    timeout: NodeJS.Timeout;
  }> = new Map();

  constructor(targetOrigin: string) {
    if (!validateMessageOrigin(targetOrigin)) {
      throw new Error(`Invalid target origin: ${targetOrigin}`);
    }
    this.targetOrigin = targetOrigin;
  }

  /**
   * Connect to iframe
   */
  connect(iframe: HTMLIFrameElement, handlers: Record<string, (data: unknown) => void>) {
    this.iframe = iframe;
    this.messageHandler = createMessageHandler(handlers);
    window.addEventListener('message', this.messageHandler);
  }

  /**
   * Disconnect from iframe
   */
  disconnect() {
    if (this.messageHandler) {
      window.removeEventListener('message', this.messageHandler);
      this.messageHandler = null;
    }
    this.iframe = null;
    
    // Clear pending requests
    this.pendingRequests.forEach((request) => {
      clearTimeout(request.timeout);
      request.reject(new Error('Connection closed'));
    });
    this.pendingRequests.clear();
  }

  /**
   * Send message with response handling
   */
  send<T = unknown>(messageType: string, payload?: unknown, timeout = 5000): Promise<T> {
    return new Promise((resolve, reject) => {
      if (!this.iframe) {
        reject(new Error('Not connected to iframe'));
        return;
      }

      const messageId = `msg_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
      
      const message: MessageData = {
        type: messageType,
        payload,
        id: messageId
      };

      // Set up response handler
      const timeoutId = setTimeout(() => {
        this.pendingRequests.delete(messageId);
        reject(new Error(`Request timeout for ${messageType}`));
      }, timeout);

      this.pendingRequests.set(messageId, {
        resolve: (data) => {
          clearTimeout(timeoutId);
          resolve(data as T);
        },
        reject,
        timeout: timeoutId
      });

      const success = safePostMessage(this.iframe, message, this.targetOrigin);
      if (!success) {
        clearTimeout(timeoutId);
        this.pendingRequests.delete(messageId);
        reject(new Error('Failed to send message'));
      }
    });
  }

  /**
   * Handle response messages
   */
  handleResponse(messageId: string, data: unknown) {
    const request = this.pendingRequests.get(messageId);
    if (request) {
      request.resolve(data);
      this.pendingRequests.delete(messageId);
    }
  }

  /**
   * Handle error messages
   */
  handleError(messageId: string, error: Error) {
    const request = this.pendingRequests.get(messageId);
    if (request) {
      request.reject(error);
      this.pendingRequests.delete(messageId);
    }
  }
}

/**
 * Export a singleton instance for convenience
 */
export const iframeCommunicator = new IframeCommunicator('https://chat.quazfenton.xyz');
