import { Component, ErrorInfo, ReactNode } from "react";

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

export default class ErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[PARTGEN ErrorBoundary]", error, info.componentStack);
  }

  render() {
    if (this.state.error) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-[var(--paper)] p-6">
          <div className="w-full max-w-md border border-red-700 bg-white p-4">
            <div className="label mb-1 text-red-700">Непредвиденная ошибка</div>
            <div className="mono mb-3 break-words text-[12px] text-zinc-800">{this.state.error.message}</div>
            <button type="button" className="btn" onClick={() => location.reload()}>
              Перезагрузить приложение
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
