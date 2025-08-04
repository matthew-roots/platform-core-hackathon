import React from "react";
import ReactDOM from "react-dom/client";
import { AppShell } from "../app-shell/src/AppShell";

// Get the root element
const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Root element not found");
}

// Create root and render the application
const root = ReactDOM.createRoot(rootElement);

root.render(
  <React.StrictMode>
    <AppShell />
  </React.StrictMode>,
);
