# UrbanFlow Mathematics Reference

UrbanFlow models a four-road intersection (North, South, East, West) under Indian left-hand traffic conventions using five foundational matrix operations implemented in Python and NumPy.

---

## 1. Matrix Representation

Every movement state at the junction is stored in a `4 × 4` matrix using consistent road order:

```
Index 0 = North
Index 1 = South
Index 2 = East
Index 3 = West
```

- **Rows** represent incoming roads.
- **Columns** represent outgoing roads.
- **Diagonal entries `(i, i)`** are always `0` because U-turns are excluded.

### Indian Left-Hand Traffic Turning Map

| Incoming Road | Left Turn | Straight | Right Turn |
| --- | --- | --- | --- |
| North (0) | East (2) | South (1) | West (3) |
| South (1) | West (3) | North (0) | East (2) |
| East (2) | South (1) | West (3) | North (0) |
| West (3) | North (0) | East (2) | South (1) |

### Python Example

```python
import numpy as np

queue = np.array([
    [0, 6, 2, 3],
    [5, 0, 1, 2],
    [2, 2, 0, 7],
    [1, 2, 5, 0],
])
```

---

## 2. Matrix Multiplication — Volume Distribution

Incoming total vehicle counts per road (`v`) are distributed into a `4 × 4` origin-destination demand matrix using the turning proportion matrix `P`:

```
F = diag(v) × P
```

Each active row of `P` sums to `1.0`. Fractional results are converted to integers per row using the largest-remainder method so total vehicle counts per incoming road are preserved exactly.

### Numerical Example

Suppose `v = [100, 80, 120, 90]` and each road splits `25%` Left, `50%` Straight, `25%` Right:

```
       N     S     E     W
N  [   0    50    25    25 ]
S  [  40     0    20    20 ]
E  [  30    30     0    60 ]
W  [  22.5  22.5  45     0 ]  -> rounded preserving row sum 90: [23, 22, 45, 0]
```

### Python Code

```python
flow_float = np.diag(volumes) @ proportions
```

---

## 3. Scalar Multiplication — Phase Clearance Capacity

Theoretical clearance capacity for a green phase is calculated by multiplying the road discharge rate (vehicles/second) by green duration (seconds):

```
Capacity = Discharge Rate × Green Duration
```

### Numerical Example

```
Discharge Rate = 0.6 vehicles/second
Green Duration = 25 seconds
Capacity       = 0.6 × 25 = 15.0 vehicles
```

During 1-second discrete simulation timesteps, UrbanFlow maintains a fractional capacity accumulator per road while green (resetting during red, yellow, and all-red), allowing `0.5 veh/s` to permit `1` vehicle every `2` eligible green seconds.

### Python Code

```python
capacity = discharge_rate * green_duration
```

---

## 4. Matrix Addition — Accumulating Arrivals

At every 1-second timestep, new vehicle arrivals `A` are added to the existing queue `Q` to obtain the available vehicles `V` ready at the approaches:

```
V = Q + A
```

### Numerical Example

```
Q[North → South] = 6
A[North → South] = 2
V[North → South] = 6 + 2 = 8
```

### Python Code

```python
available = queue + arrivals
```

---

## 5. Matrix Subtraction — Vehicle Departures & Remaining Queue

Departures `D` cannot exceed either available vehicles `V` or signal-permitted capacity `C`:

```
D = min(V, C)
Q_next = V − D
```

Combined into the single discrete-time update equation:

```
Q_next = Q + A − D
```

Because `D = min(V, C)` and `V, C ≥ 0`, `Q_next` is guaranteed to remain non-negative at every timestep, and vehicle conservation always holds:

```
Initial Vehicles + Total Arrivals = Total Departures + Remaining Vehicles
```

### Python Code

```python
departures = np.minimum(available, capacity)
queue_next = available - departures
```

---

## Feature-to-Mathematics Mapping

| UrbanFlow Feature | Primary Matrix Concept | Formula / Implementation |
| --- | --- | --- |
| Traffic Demand & Turning Splits | Matrix Representation & Multiplication | `F = diag(v) @ P` |
| Timestep Arrival Accumulation | Matrix Addition | `V = Q + A` |
| Signal Phase Capacity & Discharge | Scalar Multiplication | `Capacity = rate * green_duration` |
| Junction Clearance & Queue Update | Matrix Subtraction | `D = min(V, C)`, `Q_next = V - D` |
| Congestion Detection | Queue Matrix Row & Total Sums | `sum(Q_next[road])`, `sum(Q_next)` |
| Waiting Time Analysis | FIFO Queues paired with `D` | `wait = t_departure - t_arrival` |
| Timing Optimization & Comparison | Identical-arrival simulation loops | Evaluates `Q + A - D` across splits |
| Live Matrix Laboratory | All Five Matrix Operations | Exposes `Q`, `A`, `V`, `C`, `D`, `Q_next`, `F` |
