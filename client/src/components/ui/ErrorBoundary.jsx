import { Component } from 'react';
import { Button, Card } from './index';

export class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error('Uncaught UI error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-paper p-6">
          <Card className="max-w-md space-y-4">
            <h1 className="font-serif text-xl font-medium text-ink">
              Something went wrong
            </h1>
            <p className="text-sm leading-relaxed text-ink-muted">
              An unexpected error interrupted this page. Reloading usually restores your workspace
              without losing saved notes or chats.
            </p>
            <Button onClick={() => window.location.reload()}>Reload page</Button>
          </Card>
        </div>
      );
    }

    return this.props.children;
  }
}
