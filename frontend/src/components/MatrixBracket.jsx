import React from "react";
import { motion } from "motion/react";
import { ROADS } from "../lib/playback";

const SHORT_ROADS = ["N", "S", "E", "W"];

const TONE_COLOR = {
  teal: "var(--uf-accent)",
  green: "var(--uf-accent)",
  amber: "#B45309",
  neutral: "var(--uf-muted)",
};

export default function MatrixBracket({
  label,
  symbol,
  matrix,
  decimals = 0,
  selectedCell = null,
  selectedRoad = null,
  onSelectCell,
  onSelectRoad,
  editable = false,
  onChangeCell,
  highlightTone = "teal",
  showDiagonal = false,
}) {
  const format = (value) => (decimals > 0 ? Number(value).toFixed(decimals) : value);

  return (
    <div className="inline-flex flex-col gap-2">
      <div className="flex items-center gap-2 px-0.5">
        <span
          className="min-w-8 h-8 px-1.5 rounded-[9px] uf-clay flex items-center justify-center font-mono-num text-[10px] font-bold shrink-0 whitespace-nowrap"
          style={{ color: TONE_COLOR[highlightTone] || TONE_COLOR.teal }}
        >
          {symbol}
        </span>
        <div className="min-w-0">
          <div className="text-[11.5px] font-bold text-[var(--uf-ink)] truncate">{label}</div>
          <div className="uf-kicker uf-kicker--xs">4 × 4 matrix</div>
        </div>
        {editable && (
          <span className="uf-chip uf-chip--accent ml-auto" style={{ fontSize: "9.5px" }}>
            editable
          </span>
        )}
      </div>

      <div className="uf-clay rounded-[18px] p-3">
        <div className="flex">
          <div className="w-[22px] shrink-0" />
          <div className="grid grid-cols-4 gap-1 px-2.5 pb-1">
            {SHORT_ROADS.map((short, column) => (
              <span
                key={short}
                className="w-10 text-center font-mono-num text-[9px] font-semibold text-[var(--uf-faint)]"
                title={`To ${ROADS[column]}`}
              >
                {short}
              </span>
            ))}
          </div>
        </div>

        <div className="flex items-stretch">
          <div className="flex flex-col gap-1 pr-1.5">
            {SHORT_ROADS.map((short, row) => {
              const isRowActive = selectedRoad === row;
              return (
                <button
                  key={short}
                  type="button"
                  onClick={() => onSelectRoad?.(isRowActive ? null : row)}
                  className={`w-4 h-[34px] flex items-center justify-center rounded font-mono-num text-[9px] font-semibold transition-colors ${
                    isRowActive
                      ? "bg-[var(--uf-accent)] text-white"
                      : "text-[var(--uf-faint)] hover:text-[var(--uf-ink)]"
                  }`}
                  title={`Highlight ${ROADS[row]} approach`}
                  aria-label={`Highlight ${ROADS[row]} approach`}
                >
                  {short}
                </button>
              );
            })}
          </div>

          <div className="relative px-2.5 py-1.5">
            <div
              className="absolute left-0 top-1 bottom-1 w-2 border-l-2 border-y-2 border-[rgba(22,24,29,0.38)] rounded-l-[3px] pointer-events-none"
              aria-hidden="true"
            />
            <div
              className="absolute right-0 top-1 bottom-1 w-2 border-r-2 border-y-2 border-[rgba(22,24,29,0.38)] rounded-r-[3px] pointer-events-none"
              aria-hidden="true"
            />

            <div className="grid grid-cols-4 gap-1">
              {ROADS.map((_, row) =>
                ROADS.map((__, column) => {
                  const isDiagonal = row === column;
                  const isStructuralZero = isDiagonal && !showDiagonal;
                  const value = matrix?.[row]?.[column] ?? 0;
                  const isSelected =
                    selectedCell && selectedCell[0] === row && selectedCell[1] === column;
                  const inRow = selectedRoad === row && !isDiagonal;

                  if (editable && !isDiagonal && !isStructuralZero) {
                    return (
                      <input
                        key={`${row}-${column}`}
                        type="number"
                        inputMode="decimal"
                        step={decimals > 0 ? "0.05" : "1"}
                        min={0}
                        value={value}
                        onChange={(event) => onChangeCell?.(row, column, Number(event.target.value))}
                        className="matrix-cell"
                        title={`${ROADS[row]} → ${ROADS[column]}`}
                        aria-label={`${ROADS[row]} to ${ROADS[column]} value`}
                      />
                    );
                  }

                  const cellClass = isStructuralZero
                    ? "matrix-cell matrix-cell--diag"
                    : isSelected
                    ? "matrix-cell matrix-cell--selected"
                    : inRow
                    ? "matrix-cell matrix-cell--row"
                    : "matrix-cell";

                  return (
                    <motion.button
                      key={`${row}-${column}`}
                      type="button"
                      disabled={isDiagonal}
                      whileTap={!isDiagonal && !isStructuralZero ? { scale: 0.94 } : undefined}
                      onClick={() => !isDiagonal && onSelectCell?.([row, column])}
                      title={
                        isStructuralZero
                          ? "Diagonal is 0 (U-turns excluded)"
                          : isDiagonal
                          ? `${ROADS[row]} diagonal volume: ${format(value)}`
                          : `${ROADS[row]} → ${ROADS[column]}: ${format(value)}`
                      }
                      className={`${cellClass} ${
                        isDiagonal ? "cursor-default" : ""
                      }`}
                      style={
                        !isStructuralZero && !isSelected && !inRow && Number(value) === 0
                          ? { color: "var(--uf-faint)" }
                          : !isStructuralZero && isDiagonal
                          ? { color: "var(--uf-accent-deep)" }
                          : undefined
                      }
                    >
                      {isStructuralZero ? "0" : format(value)}
                    </motion.button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
