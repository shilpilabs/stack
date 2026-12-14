import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import App from "./App"
import "./index.css"

import { apply } from "./lib/settings"
apply() // theme, accent and light/dark (follows the system unless a theme fixes it)

createRoot(document.getElementById("root")!).render(<StrictMode><App /></StrictMode>)
