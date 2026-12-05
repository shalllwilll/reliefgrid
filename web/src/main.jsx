import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Provider } from "react-redux";
import { store } from "./store/index.js";
import { toast } from "sonner";
import { connect, onNotice } from "./data/connection.js";
import App from "./App.jsx";
import "./styles.css";

onNotice((message, kind) => (kind === "ok" ? toast.success(message) : toast.warning(message, { description: "Click the SIMULATED badge to reconnect." })));
connect();

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <Provider store={store}>
      <App />
    </Provider>
  </StrictMode>,
);
