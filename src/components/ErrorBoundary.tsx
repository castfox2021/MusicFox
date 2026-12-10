import React from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    if (import.meta.env.DEV) {
      console.error('[MusicFox ErrorBoundary]', error, info.componentStack);
    }
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null });
  };

  private handleReload = () => {
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) {
      return this.props.children;
    }

    return (
      <div className="min-h-screen bg-[#030303] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-[#141414] border border-white/10 p-6 text-center shadow-2xl">
          <div className="w-12 h-12 rounded-full bg-[#ff0000]/15 text-[#ff4e45] flex items-center justify-center mx-auto mb-4">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold mb-2">화면을 표시하는 중 문제가 발생했습니다</h1>
          <p className="text-sm text-[#aaaaaa] mb-5 leading-relaxed">
            일시적인 오류일 수 있습니다. 다시 시도하거나 페이지를 새로고침해주세요.
          </p>
          {import.meta.env.DEV && this.state.error?.message && (
            <pre className="text-left text-xs text-[#ff8a80] bg-black/50 border border-white/10 rounded-lg p-3 mb-5 overflow-x-auto max-h-32">
              {this.state.error.message}
            </pre>
          )}
          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={this.handleReset}
              className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-sm font-medium transition-colors cursor-pointer"
            >
              다시 시도
            </button>
            <button
              type="button"
              onClick={this.handleReload}
              className="px-4 py-2 rounded-full bg-white text-black hover:bg-white/90 text-sm font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              새로고침
            </button>
          </div>
        </div>
      </div>
    );
  }
}
