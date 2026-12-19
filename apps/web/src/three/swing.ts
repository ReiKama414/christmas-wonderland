/** Damped pendulum that hangs an ornament: `ax` tips it away from the tree, `az` swings it sideways (radians). */
export interface SwingState {
  ax: number;
  az: number;
  vx: number;
  vz: number;
}

/** Advance the swing by `dt` seconds. Branches behind the ornament stop it swinging into the tree. */
export function stepSwing(st: SwingState, dt: number, wind: number, scale: number, restTilt: number) {
  const k = 18 / Math.max(0.6, scale);
  const c = 1.6;
  st.vx += (-k * (st.ax - restTilt) - c * st.vx + wind * 0.4) * dt;
  st.vz += (-k * st.az - c * st.vz + wind) * dt;
  st.ax += st.vx * dt;
  st.az += st.vz * dt;
  if (st.ax < -0.12) {
    st.ax = -0.12;
    st.vx = Math.abs(st.vx) * 0.3;
  }
}
