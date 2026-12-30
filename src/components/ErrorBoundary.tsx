import React, { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RefreshCw, Trash2 } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
  };

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('BidCamp ErrorBoundary caught an uncaught error:', error, errorInfo);
  }

  private handleRetry = () => {
    this.setState({ hasError: false, error: null });
  };

  private handleReload = () => {
    window.location.reload();
  };

  private handleResetAndReload = () => {
    try {
      localStorage.removeItem('crickauction_history_v1');
      localStorage.removeItem('ipl_auction_showdown_picks_v1');
      localStorage.removeItem('bidcamp_theme_v1');
    } catch {
      // ignore
    }
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-[#06090f] px-4 text-white">
          <div className="w-full max-w-md rounded-2xl border border-white/12 bg-[#0d121f] p-6 shadow-2xl text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-crimson/20 text-crimson-strong">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <h1 className="font-display mt-4 text-3xl font-bold tracking-wide">
              Something went wrong
            </h1>
            <p className="mt-2 text-xs sm:text-sm text-slate-400">
              BidCamp hit an unexpected issue loading the interface.
            </p>
            {this.state.error?.message && (
              <div className="mt-4 rounded-xl border border-white/8 bg-black/40 p-3 text-left font-mono text-xs text-rose-300 break-words max-h-32 overflow-y-auto">
                {this.state.error.message}
              </div>
            )}
            <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
              <button
                type="button"
                onClick={this.handleRetry}
                className="cursor-pointer inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-accent px-4 text-xs font-bold text-accent-ink hover:bg-accent-hover transition-colors"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Try Again</span>
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="cursor-pointer inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/10 px-4 text-xs font-bold text-white hover:bg-white/15 transition-colors"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Reload App</span>
              </button>
              <button
                type="button"
                onClick={this.handleResetAndReload}
                className="cursor-pointer inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-4 text-xs font-semibold text-slate-300 hover:text-white transition-colors"
                title="Clears saved local preferences and reloads fresh"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear Cache & Reload</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
