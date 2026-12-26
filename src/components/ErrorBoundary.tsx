import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    message: '',
  };

  public static getDerivedStateFromError(error: Error): State {
    let readable = 'אירעה שגיאה בלתי צפויה בעבודה מול השרת.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; operationType?: string };
      if (parsed.error?.toLowerCase().includes('quota exceeded')) {
        readable = 'מכסת השימוש היומית ב-Firebase הסתיימה. יש לנסות שוב לאחר חידוש המכסה.';
      } else if (parsed.error?.toLowerCase().includes('permission')) {
        readable = 'אין הרשאה לבצע פעולה זו. ודא שהתחברת עם חשבון רשום ומאומת בדפדפן ושהפעולה היא בתוך הדומיין שלך.';
      }
    } catch {
      if (error.message && !error.message.startsWith('{')) {
        readable = error.message;
      }
    }
    return { hasError: true, message: readable };
  }

  public componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Workspace ErrorBoundary caught error:', error, info);
  }

  private handleReload = () => {
    this.setState({ hasError: false, message: '' });
    window.location.reload();
  };

  public render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen bg-slate-50 flex items-center justify-center p-6"
        >
          <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8 text-center">
            <div className="mx-auto mb-4 w-12 h-12 rounded-full bg-red-50 flex items-center justify-center text-red-700">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-semibold text-slate-900 mb-2">
              תקלה זמנית בטעינת המערכת
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed mb-6">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={this.handleReload}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-700 hover:bg-blue-800 text-white text-sm font-medium rounded-lg transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              טען מחדש
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
