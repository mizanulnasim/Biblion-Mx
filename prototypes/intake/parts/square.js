// ---- From the cover (u, v in 0..1) to the picture. ----
export function homography(c) {
  const U = [[0, 0], [1, 0], [1, 1], [0, 1]], A = [], b = [];
  for (let i = 0; i < 4; i++) {
    const [u, v] = U[i], [x, y] = c[i];
    A.push([u, v, 1, 0, 0, 0, -u * x, -v * x]); b.push(x);
    A.push([0, 0, 0, u, v, 1, -u * y, -v * y]); b.push(y);
  }
  const h = solve(A, b);
  return [[h[0], h[1], h[2]], [h[3], h[4], h[5]], [h[6], h[7], 1]];
}
const toImage = (H, u, v) => { const z = H[2][0] * u + H[2][1] * v + H[2][2]; return [(H[0][0] * u + H[0][1] * v + H[0][2]) / z, (H[1][0] * u + H[1][1] * v + H[1][2]) / z]; };
