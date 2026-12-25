# UrbanFlow

**Matrix-Based Traffic Congestion Analysis and Signal Timing Simulator**

UrbanFlow is a focused four-page traffic simulation product that models vehicle movement at a four-road intersection (North, South, East, West) under Indian left-hand traffic conventions using `4 × 4` NumPy matrix operations and a 1-second discrete-time FastAPI engine.

---

## Application Pages

1. **Home (`/`)** — Editorial introduction with an animated four-road junction connected directly to a `4 × 4` movement matrix.
2. **Simulator (`/simulator`)** — Interactive top-down junction workspace supporting both **Manual Simulation** (scenario presets, road density sliders, signal green duration controls, expandable turning splits, discharge rates, clearance timings, and custom `localStorage` presets) and **Historical Traffic** (`Banglore_traffic_Dataset.csv` dependent Area → Road → Observation Date selection with live dataset preview and normalized demand inputs), plus playback controls (`Start`, `Pause`, `Reset`, `Step +1s`, timeline scrubber, `0.5×`–`4×` speeds).
3. **Analysis (`/analysis`)** — Displays Average Waiting Time, Total Waiting Vehicles, Most Congested Road, Vehicles Cleared, input provenance (`Manual Simulation` or `Historical Traffic`), a one-click **Find Better Signal Timings** action with before-and-after comparison, optional side-by-side junction playback, expandable tested candidates, and three analytical charts (including dedicated seconds and vehicle scales in `ComparisonBarChart`).
4. **Matrix Lab (`/matrix-lab`)** — Interactive workspace for all five matrix operations (`Matrix Representation`, `Matrix Addition`, `Matrix Subtraction`, `Scalar Multiplication`, `Matrix Multiplication`) with mathematical brackets, timestep inspection, manual calculation mode, and cell-to-junction path highlighting.

---

## Technology Stack

- **Frontend:** React (JavaScript/JSX), Vite, Tailwind CSS, React Router, Lucide React, Recharts, Motion for React, HTML5 Canvas & SVG.
- **Backend:** Python 3, FastAPI, NumPy, Pydantic, Uvicorn, Pytest, HTTPX.
- **Storage & Data:** JSON (`backend/scenarios.json`) for predefined simulated scenarios, `Banglore_traffic_Dataset.csv` (`8,936` historical observation rows) for Historical Traffic mode, and browser `localStorage` for saved custom presets.

---

## Traffic Input Modes

- **Manual Simulation:** Configure predefined scenarios or custom road densities (veh/min), left/straight/right turning splits, per-road discharge rates, initial queues, and 4-phase green/clearance durations.
- **Historical Traffic:** Dynamically select an **Area**, **Road / Intersection**, and **Observation Date** from `Banglore_traffic_Dataset.csv`. Recorded traffic volume is normalized across `24.0` hours (`estimated_hourly_volume = volume / 24`) and distributed into four-road simulated arrival rates using documented equal (`25%` per road) directional and (`25% / 50% / 25%`) turning proportions so the exact same matrix-based simulation engine drives playback, analysis, and Matrix Lab.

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
│   ├── dataset.py           # Bengaluru CSV loader, dependent options & demand normalization
│   ├── scenarios.json       # Predefined simulated scenarios
│   ├── requirements.txt
│   └── test_urbanflow.py    # Automated math, simulation, dataset, optimization & API tests
├── frontend/
│   ├── public/favicon.svg
│   ├── src/
│   │   ├── components/
│   │   │   ├── TopNav.jsx
│   │   │   ├── TrafficCanvas.jsx
│   │   │   ├── MatrixBracket.jsx
│   │   │   ├── Charts.jsx
│   │   │   └── ui.jsx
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
├── Banglore_traffic_Dataset.csv
├── MATHEMATICS.md
├── SKILL.md
└── README.md

---

## API Overview

All endpoints are served under `/api/v1`:

- `GET /api/v1/health` — Engine health and CSV dataset load status.
- `GET /api/v1/scenarios` & `GET /api/v1/scenarios/{scenario_id}` — Predefined traffic scenarios.
- `POST /api/v1/traffic/validate` — Validate a road and signal configuration.
- `POST /api/v1/matrices/calculate` — Compute the 5 matrix operations (`diag(v) @ P`, `rate * green`, `Q + A`, `V - D`).
- `POST /api/v1/simulation/run` — Execute the 1-second discrete-time FIFO junction simulation.
- `POST /api/v1/optimization/run` — Evaluate alternative green splits under identical arrivals.
- `POST /api/v1/comparison/run` — Compare baseline vs recommended signals on identical arrivals.
- `GET /api/v1/dataset/options` & `GET /api/v1/dataset/observation` — Query dependent Bengaluru locations, dates, and normalized demand inputs.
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
