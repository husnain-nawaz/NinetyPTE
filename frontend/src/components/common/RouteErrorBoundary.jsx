import { Component } from 'react';

export default class RouteErrorBoundary extends Component {
  state = { navigationKey: this.props.navigationKey, failed: false };

  static getDerivedStateFromProps({ navigationKey }, state) {
    return navigationKey === state.navigationKey ? null : { navigationKey, failed: false };
  }

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;

    return (
      <div role="alert" className="mx-auto max-w-lg px-6 py-20 text-center dark:text-slate-100">
        <h1 className="text-xl font-bold">This page couldn’t load</h1>
        <button type="button" onClick={() => window.location.reload()} className="mt-4 min-h-11 rounded-lg bg-theme-primary px-4 font-semibold text-theme-on-primary">
          Reload page
        </button>
      </div>
    );
  }
}
