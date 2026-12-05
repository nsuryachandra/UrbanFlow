# UrbanFlow

**Matrix-Based Traffic Congestion Analysis and Signal Timing Simulator**

UrbanFlow is a focused four-page traffic simulation product that models vehicle movement at a four-road intersection (North, South, East, West) under Indian left-hand traffic conventions using `4 × 4` NumPy matrix operations and a 1-second discrete-time FastAPI engine.

---

## Application Pages

1. **Home (`/`)** — Editorial introduction with an animated four-road junction connected directly to a `4 × 4` movement matrix.
2. **Simulator (`/simulator`)** — Interactive top-down junction workspace with scenario selection, road density sliders, signal green duration controls, playback controls (`Start`, `Pause`, `Reset`, `Step +1s`, timeline scrubber, `0.5×`–`4×` speeds), and an expandable settings drawer for turning splits, discharge rates, clearance timings, and custom presets.
3. **Analysis (`/analysis`)** — Displays Average Waiting Time, Total Waiting Vehicles, Most Congested Road, Vehicles Cleared, a one-click **Find Better Signal Timings** action with before-and-after comparison, optional side-by-side junction playback, expandable tested candidates, and three analytical charts.
4. **Matrix Lab (`/matrix-lab`)** — Interactive workspace for all five matrix operations (`Matrix Representation`, `Matrix Addition`, `Matrix Subtraction`, `Scalar Multiplication`, `Matrix Multiplication`) with mathematical brackets, timestep inspection, manual calculation mode, and cell-to-junction path highlighting.

---

## Technology Stack

- **Frontend:** React (JavaScript/JSX), Vite, Tailwind CSS, React Router, Lucide React, Recharts, GSAP, Motion for React, HTML5 Canvas & SVG.
- **Backend:** Python 3, FastAPI, NumPy, Pydantic, Uvicorn, Pytest.
- **Storage:** JSON (`backend/scenarios.json`) for predefined simulated scenarios and browser `localStorage` for saved custom presets.

---

## Project Structure

```text
UrbanFlow/
├── backend/
│   ├── main.py              # FastAPI app and /api/v1 endpoints
│   ├── models.py            # Pydantic validation schemas
│   ├── matrices.py          # Five core 4x4 NumPy matrix operations
│   ├── simulation.py        # 1-second discrete-time FIFO simulation engine
│   ├── optimizer.py         # Signal timing comparison & before/after metrics
│   ├── scenarios.json       # Predefined simulated scenarios
│   ├── requirements.txt
│   └── test_urbanflow.py    # Automated math, simulation, optimization & API tests
├── frontend/
│   ├── public/favicon.svg
│   ├── src/
│   │   ├── components/
│   │   │   ├── TopNav.jsx
│   │   │   ├── TrafficCanvas.jsx
│   │   │   ├── MatrixBracket.jsx
│   │   │   └── Charts.jsx
│   │   ├── context/SimulationContext.jsx
│   │   ├── lib/
│   │   │   ├── api.js
│   │   │   ├── motion.js
│   │   │   └── playback.js
│   │   ├── pages/
│   │   │   ├── Home.jsx
│   │   │   ├── Simulator.jsx
│   │   │   ├── Analysis.jsx
│   │   │   └── MatrixLab.jsx
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   └── index.css
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── MATHEMATICS.md
└── README.md
```

---

## Installation & Execution

### Backend

```bash
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

### Tests & Production Build

```bash
cd backend
.\.venv\Scripts\pytest.exe -v

cd frontend
npm run build
```

See [MATHEMATICS.md](./MATHEMATICS.md) for detailed matrix formulas and numerical examples.
