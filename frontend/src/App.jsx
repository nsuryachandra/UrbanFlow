import React from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { AnimatePresence } from "motion/react";
import { SimulationProvider } from "./context/SimulationContext";
import TopNav from "./components/TopNav";
import Home from "./pages/Home";
import Simulator from "./pages/Simulator";
import Analysis from "./pages/Analysis";
import MatrixLab from "./pages/MatrixLab";

function ProductShell() {
  const location = useLocation();

  return (
    <div className="min-h-screen flex flex-col">
      <TopNav />
      <main className="flex-1">
        <AnimatePresence mode="wait" initial={false}>
          <Routes location={location} key={location.pathname}>
            <Route path="/" element={<Home />} />
            <Route path="/simulator" element={<Simulator />} />
            <Route path="/analysis" element={<Analysis />} />
            <Route path="/matrix-lab" element={<MatrixLab />} />
            <Route path="*" element={<Navigate to="/simulator" replace />} />
          </Routes>
        </AnimatePresence>
      </main>
    </div>
  );
}

export default function App() {
  return (
    <SimulationProvider>
      <BrowserRouter>
        <ProductShell />
      </BrowserRouter>
    </SimulationProvider>
  );
}
