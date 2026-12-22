import React from 'react';
import { RefreshCw, ShieldAlert } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    let message = 'Something went wrong while rendering the hub.';
    if (error instanceof Error) {
      try {
        const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
        if (parsed && typeof parsed.error === 'string') {
          message = `Cloud sync could not complete (${parsed.operationType ?? 'sync'}). Your local save is safe.`;
        } else if (error.message) {
          message = error.message;
        }
      } catch {
        message = error.message || message;
      }
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: unknown) {
    console.error('Hub ErrorBoundary caught error:', error);
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#0b0d12] text-[#f3f5f8] flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl border border-white/10 bg-[#141720] p-6 shadow-2xl space-y-4 text-center">
          <div className="mx-auto w-12 h-12 rounded-xl bg-amber-500/15 border border-amber-400/30 flex items-center justify-center text-amber-300">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-black tracking-tight">RacerJay&apos;s Gaming Hub</h1>
          <p className="text-sm text-[#a6b0c0] leading-relaxed">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm bg-amber-400 text-[#0b0d12] hover:bg-amber-300 transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Reload Hub
          </button>
        </div>
      </div>
    );
  }
}
