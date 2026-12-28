/**
 * Dense linear system solver using Gaussian elimination with partial pivoting.
 * Used by the Modified Nodal Analysis (MNA) circuit solver.
 */
export function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  if (n === 0) return [];

  // Build augmented matrix copy
  const M: number[][] = new Array(n);
  for (let i = 0; i < n; i++) {
    const row = new Array(n + 1);
    const src = A[i];
    for (let j = 0; j < n; j++) row[j] = src[j];
    row[n] = b[i];
    M[i] = row;
  }

  for (let col = 0; col < n; col++) {
    // Partial pivoting
    let pivotRow = col;
    let maxVal = Math.abs(M[col][col]);
    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(M[row][col]);
      if (val > maxVal) {
        maxVal = val;
        pivotRow = row;
      }
    }

    if (maxVal < 1e-13 || !Number.isFinite(maxVal)) {
      return null; // Singular or numerically unstable
    }

    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }

    const pivot = M[col][col];
    for (let row = col + 1; row < n; row++) {
      const factor = M[row][col] / pivot;
      if (factor === 0) continue;
      M[row][col] = 0;
      for (let j = col + 1; j <= n; j++) {
        M[row][j] -= factor * M[col][j];
      }
    }
  }

  // Back substitution
  const x = new Array<number>(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = M[i][n];
    for (let j = i + 1; j < n; j++) {
      sum -= M[i][j] * x[j];
    }
    const diag = M[i][i];
    if (Math.abs(diag) < 1e-13) return null;
    const val = sum / diag;
    if (!Number.isFinite(val)) return null;
    x[i] = val;
  }

  return x;
}
