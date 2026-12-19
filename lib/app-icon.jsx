import { ImageResponse } from 'next/og';

const ACCENT = '#047857'; // emerald-700, matches --primary in light mode

/**
 * App icon drawn in code (a dumbbell on the accent colour), rendered to PNG at any size.
 * `maskable` adds safe-zone padding so Android can crop it to any shape.
 */
export function renderAppIcon(size, { maskable = false } = {}) {
  const s = size / 100; // design on a 100-unit grid
  const scale = maskable ? 0.62 : 0.8;
  const unit = s * scale;
  const plate = (h) => ({ width: 9 * unit, height: h * unit, background: 'white', borderRadius: 3 * unit });

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: ACCENT,
          borderRadius: maskable ? 0 : 22 * s,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', transform: 'rotate(-35deg)' }}>
          <div style={plate(30)} />
          <div style={{ ...plate(46), marginLeft: 3 * unit }} />
          <div style={{ width: 34 * unit, height: 8 * unit, background: 'white', borderRadius: 2 * unit }} />
          <div style={{ ...plate(46), marginRight: 3 * unit }} />
          <div style={plate(30)} />
        </div>
      </div>
    ),
    { width: size, height: size },
  );
}
