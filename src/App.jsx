import React from "react";
import ChatBot from "./components/ChatBot";
import "./App.css";

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidCatch(error) {
    console.error("SALAM SALAM AI crashed while rendering:", error);
  }
  render() {
    if (this.state.error) {
      return (
        <main style={{ minHeight: "100vh", background: "#0b0d11", color: "#f1eee8", display: "grid", placeItems: "center", padding: "24px", fontFamily: "Arial, sans-serif" }}>
          <section style={{ maxWidth: "560px", width: "100%", border: "1px solid #b8e3d044", borderRadius: "18px", padding: "28px", background: "#111820" }}>
            <div style={{ color: "#b8e3d0", letterSpacing: "3px", fontSize: "11px" }}>SALAM SALAM AI</div>
            <h1 style={{ fontSize: "24px", marginBottom: "10px" }}>A small technical issue occurred.</h1>
            <p style={{ color: "#aab5b0", lineHeight: 1.6 }}>The page could not finish loading. Your saved conversations have not intentionally been deleted. Please refresh the page; if this continues, share this error with support.</p>
            <pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", color: "#f0b6a8", background: "#090d12", padding: "12px", borderRadius: "9px", fontSize: "12px" }}>{String(this.state.error?.message || this.state.error)}</pre>
            <button onClick={() => window.location.reload()} style={{ border: 0, borderRadius: "9px", padding: "11px 16px", background: "#b8e3d0", color: "#102019", fontWeight: 700 }}>Reload SALAM SALAM AI</button>
          </section>
        </main>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return <AppErrorBoundary><ChatBot /></AppErrorBoundary>;
}
