import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import '../styles/globals.css';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class PopupErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error?.message || 'Unexpected UI error' };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[Toffee] Popup render error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex flex-col items-center justify-center h-[600px] bg-[#0A0A0A] p-6 text-center text-white space-y-4">
          <p className="text-base font-semibold">Something went wrong</p>
          <p className="text-xs text-white/60 break-words max-w-[300px]">
            {this.state.message}
          </p>
          <button
            onClick={() => window.location.reload()}
            className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-medium transition-colors"
          >
            Reload Toffee
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const root = document.getElementById('root');
if (root) {
  ReactDOM.createRoot(root).render(
    <React.StrictMode>
      <PopupErrorBoundary>
        <App />
      </PopupErrorBoundary>
    </React.StrictMode>
  );
}
