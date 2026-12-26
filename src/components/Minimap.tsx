import { MinimapPoint, MinimapRacer } from '../game/types';

interface MinimapProps {
  points: MinimapPoint[];
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  racers: MinimapRacer[];
  parcelWorldPos: MinimapPoint | null;
  distanceLeftM: number;
  progressPct: number;
}

export function Minimap({
  points,
  bounds,
  racers,
  parcelWorldPos,
  distanceLeftM,
  progressPct,
}: MinimapProps) {
  if (points.length < 2) return null;

  const width = 128;
  const height = 216;
  const pad = 14;

  const spanX = Math.max(1, bounds.maxX - bounds.minX);
  const spanZ = Math.max(1, bounds.maxZ - bounds.minZ);
  const scale = Math.min((width - pad * 2) / spanX, (height - pad * 2) / spanZ);

  const offsetX = (width - spanX * scale) / 2;
  const offsetY = (height - spanZ * scale) / 2;

  // Map Z from start (near 0 at bottom) to finish (negative Z at top)
  const mapX = (wx: number) => offsetX + (wx - bounds.minX) * scale;
  const mapY = (wz: number) => height - (offsetY + (bounds.maxZ - wz) * scale);

  const pathD = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${mapX(p.x).toFixed(1)} ${mapY(p.z).toFixed(1)}`)
    .join(' ');

  const startPt = points[0];
  const endPt = points[points.length - 1];

  return (
    <div
      className="pointer-events-none flex flex-col items-center rounded-xl border border-amber-400/35 bg-[#12100e]/85 p-2 shadow-xl"
      aria-label="Route Minimap"
    >
      <div className="mb-1 flex w-full items-center justify-between px-1 text-[10px] font-bold tracking-wider text-amber-300 uppercase">
        <span>Route</span>
        <span className="font-mono-num text-white">{distanceLeftM}m</span>
      </div>

      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="overflow-visible rounded-lg bg-[#1d1a16]"
      >
        {/* Outer winding road border */}
        <path
          d={pathD}
          fill="none"
          stroke="#0c0a09"
          strokeWidth={13}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Asphalt surface */}
        <path
          d={pathD}
          fill="none"
          stroke="#52525b"
          strokeWidth={9}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        {/* Center yellow dashed line */}
        <path
          d={pathD}
          fill="none"
          stroke="#facc15"
          strokeWidth={1.3}
          strokeDasharray="4 4"
          strokeLinecap="round"
          strokeOpacity={0.7}
        />

        {/* Start line marker */}
        <circle
          cx={mapX(startPt.x)}
          cy={mapY(startPt.z)}
          r={4.2}
          fill="#facc15"
          stroke="#18181b"
          strokeWidth={1.5}
        />

        {/* Finish Drop-off marker */}
        <g transform={`translate(${mapX(endPt.x)}, ${mapY(endPt.z)})`}>
          <circle r={6.2} fill="#16a34a" stroke="#fef08a" strokeWidth={2} />
          <rect x={-2.5} y={-2.5} width={5} height={5} fill="#ffffff" />
        </g>

        {/* Dropped/Wild Parcel on road */}
        {parcelWorldPos && (
          <g transform={`translate(${mapX(parcelWorldPos.x)}, ${mapY(parcelWorldPos.z)})`}>
            <circle r={7} fill="#facc15" fillOpacity={0.35} />
            <rect
              x={-3.5}
              y={-3.5}
              width={7}
              height={7}
              fill="#facc15"
              stroke="#dc2626"
              strokeWidth={1.4}
            />
          </g>
        )}

        {/* Rival racers */}
        {racers
          .filter((r) => !r.isPlayer)
          .map((r) => (
            <g key={r.id} transform={`translate(${mapX(r.x)}, ${mapY(r.z)})`}>
              {r.hasParcel && <circle r={7.5} fill="#facc15" fillOpacity={0.4} stroke="#facc15" strokeWidth={1.2} />}
              <circle
                r={r.crashed ? 3 : 4}
                fill={r.color}
                stroke={r.crashed ? '#ef4444' : '#0c0a09'}
                strokeWidth={1.4}
              />
            </g>
          ))}

        {/* Player racer arrow */}
        {racers
          .filter((r) => r.isPlayer)
          .map((p) => {
            const deg = (-(p.heading * 180) / Math.PI + 180) % 360;
            return (
              <g key={p.id} transform={`translate(${mapX(p.x)}, ${mapY(p.z)})`}>
                {p.hasParcel && <circle r={9.5} fill="#facc15" fillOpacity={0.38} stroke="#facc15" strokeWidth={1.5} />}
                <g transform={`rotate(${deg})`}>
                  <polygon
                    points="0,-7 5.2,5.5 0,2.8 -5.2,5.5"
                    fill="#ffffff"
                    stroke={p.crashed ? '#ef4444' : '#0c0a09'}
                    strokeWidth={1.6}
                    strokeLinejoin="round"
                  />
                </g>
              </g>
            );
          })}
      </svg>

      {/* Progress strip */}
      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
        <div
          className="h-full bg-amber-400 transition-[width] duration-150"
          style={{ width: `${Math.min(100, Math.max(0, progressPct))}%` }}
        />
      </div>
    </div>
  );
}
