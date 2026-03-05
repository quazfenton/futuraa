/**
 * Accessibility Utilities for Futuraa
 * 
 * Features:
 * - Keyboard navigation helpers
 * - Focus management
 * - Screen reader announcements
 * - ARIA utilities
 * - Reduced motion support
 */

/**
 * Focus trap for modal dialogs
 */
export const createFocusTrap = (container: HTMLElement): (() => void) => {
  const focusableElements = container.querySelectorAll<HTMLElement>(
    'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
  );
  const firstFocusable = focusableElements[0];
  const lastFocusable = focusableElements[focusableElements.length - 1];

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Tab') return;

    if (e.shiftKey) {
      if (document.activeElement === firstFocusable) {
        e.preventDefault();
        lastFocusable?.focus();
      }
    } else {
      if (document.activeElement === lastFocusable) {
        e.preventDefault();
        firstFocusable?.focus();
      }
    }
  };

  container.addEventListener('keydown', handleKeyDown);
  firstFocusable?.focus();

  return () => {
    container.removeEventListener('keydown', handleKeyDown);
  };
};

/**
 * Announce message to screen readers
 */
export const announceToScreenReader = (
  message: string,
  priority: 'polite' | 'assertive' = 'polite'
): void => {
  const announcer = document.getElementById('sr-announcer') || createAnnouncer(priority);
  announcer.textContent = '';
  // Force reflow
  void announcer.offsetHeight;
  announcer.textContent = message;
};

const createAnnouncer = (priority: 'polite' | 'assertive'): HTMLElement => {
  const announcer = document.createElement('div');
  announcer.id = 'sr-announcer';
  announcer.setAttribute('role', 'status');
  announcer.setAttribute('aria-live', priority);
  announcer.setAttribute('aria-atomic', 'true');
  announcer.className = 'sr-only';
  announcer.style.cssText = `
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
  `;
  document.body.appendChild(announcer);
  return announcer;
};

/**
 * Manage focus restoration
 */
export const createFocusManager = () => {
  let previouslyFocused: HTMLElement | null = null;

  return {
    saveFocus: () => {
      previouslyFocused = document.activeElement as HTMLElement;
    },
    restoreFocus: () => {
      previouslyFocused?.focus();
      previouslyFocused = null;
    },
  };
};

/**
 * Check if reduced motion is preferred
 */
export const prefersReducedMotion = (): boolean => {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
};

/**
 * Listen for reduced motion preference changes
 */
export const onReducedMotionChange = (
  callback: (reduced: boolean) => void
): (() => void) => {
  const mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  
  const handleChange = (e: MediaQueryListEvent) => {
    callback(e.matches);
  };

  mediaQuery.addEventListener('change', handleChange);
  return () => mediaQuery.removeEventListener('change', handleChange);
};

/**
 * Keyboard navigation for lists/grids
 */
export const createKeyboardNavigation = (
  container: HTMLElement,
  options: {
    orientation?: 'horizontal' | 'vertical';
    loop?: boolean;
    onSelect?: (element: HTMLElement) => void;
  } = {}
): (() => void) => {
  const { orientation = 'vertical', loop = true, onSelect } = options;
  const items = Array.from(container.querySelectorAll<HTMLElement>('[role="option"], [role="menuitem"], button'));
  let currentIndex = -1;

  const focusItem = (index: number) => {
    if (index < 0) {
      currentIndex = loop ? items.length - 1 : 0;
    } else if (index >= items.length) {
      currentIndex = loop ? 0 : items.length - 1;
    } else {
      currentIndex = index;
    }
    items[currentIndex]?.focus();
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    const isHorizontal = orientation === 'horizontal';
    
    switch (e.key) {
      case isHorizontal ? 'ArrowLeft' : 'ArrowUp':
        e.preventDefault();
        focusItem(currentIndex - 1);
        break;
      case isHorizontal ? 'ArrowRight' : 'ArrowDown':
        e.preventDefault();
        focusItem(currentIndex + 1);
        break;
      case 'Home':
        e.preventDefault();
        focusItem(0);
        break;
      case 'End':
        e.preventDefault();
        focusItem(items.length - 1);
        break;
      case 'Enter':
      case ' ':
        e.preventDefault();
        if (currentIndex >= 0 && onSelect) {
          onSelect(items[currentIndex]);
        }
        break;
    }
  };

  container.addEventListener('keydown', handleKeyDown);

  return () => {
    container.removeEventListener('keydown', handleKeyDown);
  };
};

/**
 * Make element accessible with proper ARIA attributes
 */
export const makeAccessible = (
  element: HTMLElement,
  options: {
    role?: string;
    label?: string;
    describedBy?: string;
    live?: 'polite' | 'assertive' | 'off';
  }
): void => {
  const { role, label, describedBy, live } = options;

  if (role) element.setAttribute('role', role);
  if (label) element.setAttribute('aria-label', label);
  if (describedBy) element.setAttribute('aria-describedby', describedBy);
  if (live) element.setAttribute('aria-live', live);
};

/**
 * Skip link component helper
 */
export const createSkipLink = (targetId: string, label = 'Skip to main content'): HTMLAnchorElement => {
  const skipLink = document.createElement('a');
  skipLink.href = `#${targetId}`;
  skipLink.textContent = label;
  skipLink.className = 'skip-link';
  skipLink.style.cssText = `
    position: absolute;
    top: -40px;
    left: 0;
    background: #000;
    color: white;
    padding: 8px;
    z-index: 100;
    transition: top 0.3s;
  `;

  skipLink.addEventListener('focus', () => {
    skipLink.style.top = '0';
  });

  skipLink.addEventListener('blur', () => {
    skipLink.style.top = '-40px';
  });

  return skipLink;
};

/**
 * Accessible modal utilities
 */
export const createAccessibleModal = (
  modal: HTMLElement,
  options: {
    titleId: string;
    descriptionId?: string;
    onClose?: () => void;
  }
): (() => void) => {
  const { titleId, descriptionId, onClose } = options;

  // Set ARIA attributes
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-labelledby', titleId);
  if (descriptionId) {
    modal.setAttribute('aria-describedby', descriptionId);
  }

  // Create focus trap
  const cleanupFocusTrap = createFocusTrap(modal);

  // Handle escape key
  const handleEscape = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && onClose) {
      onClose();
    }
  };

  modal.addEventListener('keydown', handleEscape);

  // Announce modal opening
  announceToScreenReader('Dialog opened', 'assertive');

  return () => {
    cleanupFocusTrap();
    modal.removeEventListener('keydown', handleEscape);
    announceToScreenReader('Dialog closed', 'polite');
  };
};

/**
 * Check if element is visible to screen readers
 */
export const isVisuallyHidden = (element: HTMLElement): boolean => {
  const style = window.getComputedStyle(element);
  return (
    style.position === 'absolute' &&
    style.width === '1px' &&
    style.height === '1px' &&
    style.overflow === 'hidden'
  );
};

/**
 * Get all focusable elements in container
 */
export const getFocusableElements = (container: HTMLElement): HTMLElement[] => {
  const focusableSelectors = [
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    'a[href]',
    '[tabindex]:not([tabindex="-1"])',
  ];

  return Array.from(container.querySelectorAll(focusableSelectors.join(', ')));
};

/**
 * Roving tabindex manager for custom components
 */
export const createRovingTabindex = (
  container: HTMLElement,
  options: {
    selector: string;
    orientation?: 'horizontal' | 'vertical';
  }
): (() => void) => {
  const { selector, orientation = 'vertical' } = options;

  const updateTabindex = (target: HTMLElement) => {
    container.querySelectorAll(selector).forEach((el) => {
      el.setAttribute('tabindex', el === target ? '0' : '-1');
    });
  };

  const handleKeyDown = (e: KeyboardEvent) => {
    const items = Array.from(container.querySelectorAll<HTMLElement>(selector));
    const currentIndex = items.indexOf(document.activeElement as HTMLElement);

    if (currentIndex === -1) return;

    const isHorizontal = orientation === 'horizontal';
    let nextIndex = currentIndex;

    switch (e.key) {
      case isHorizontal ? 'ArrowLeft' : 'ArrowUp':
        e.preventDefault();
        nextIndex = currentIndex > 0 ? currentIndex - 1 : items.length - 1;
        break;
      case isHorizontal ? 'ArrowRight' : 'ArrowDown':
        e.preventDefault();
        nextIndex = currentIndex < items.length - 1 ? currentIndex + 1 : 0;
        break;
    }

    if (nextIndex !== currentIndex) {
      items[nextIndex]?.focus();
      updateTabindex(items[nextIndex]);
    }
  };

  container.addEventListener('keydown', handleKeyDown);

  // Initialize first item
  const firstItem = container.querySelector<HTMLElement>(selector);
  if (firstItem) {
    updateTabindex(firstItem);
  }

  return () => {
    container.removeEventListener('keydown', handleKeyDown);
  };
};
