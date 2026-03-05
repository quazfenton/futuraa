import React from 'react';
import { monitoringService } from '@/services/monitoring';

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
  errorInfo: React.ErrorInfo | null;
}

interface ErrorBoundaryProps {
  children: React.ReactNode;
  fallback?: React.ComponentType<{ error: Error | null; errorInfo: React.ErrorInfo | null }>;
}

class ErrorBoundary extends React.Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    // Log error to monitoring service
    monitoringService.error('ErrorBoundary caught error', {
      error: error.message,
      stack: error.stack,
      componentStack: errorInfo.componentStack,
    });

    // Log to console in development
    if (import.meta.env.DEV) {
      console.error('Error caught by boundary:', error, errorInfo);
    }
  }

  render() {
    if (this.state.hasError) {
      const Fallback = this.props.fallback || DefaultErrorFallback;
      return <Fallback error={this.state.error} errorInfo={this.state.errorInfo} />;
    }

    return this.props.children;
  }
}

const DefaultErrorFallback: React.FC<{ error: Error | null; errorInfo: React.ErrorInfo | null }> = ({ error, errorInfo }) => (
  <div className="void-panel p-8 text-center" role="alert">
    <h2 className="text-xl font-mono text-electric-cyan mb-4">Something went wrong</h2>
    <p className="text-steel mb-4">
      {error?.message || 'An unexpected error occurred'}
    </p>
    {import.meta.env.DEV && errorInfo && (
      <details className="text-xs text-steel font-mono text-left mb-4 max-h-48 overflow-auto bg-surface p-2 rounded">
        <summary className="cursor-pointer mb-2">Error Details (Development)</summary>
        <div className="whitespace-pre-wrap">{errorInfo.componentStack}</div>
      </details>
    )}
    <button
      className="bg-electric-cyan/20 hover:bg-electric-cyan/30 px-4 py-2 rounded-sm font-mono transition-colors"
      onClick={() => window.location.reload()}
    >
      Reload Application
    </button>
  </div>
);

export default ErrorBoundary;
