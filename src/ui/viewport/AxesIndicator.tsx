import type { ProjectedAxis } from "../../viewer/axes";
import type { ViewPreset } from "../../viewer/stage";

interface Props {
  axes: ProjectedAxis[];
  onView: (v: ViewPreset) => void;
}

const AXIS_VIEW: Record<ProjectedAxis["id"], ViewPreset> = {
  X: "right",
  Y: "front",
  Z: "top",
};

export default function AxesIndicator({ axes, onView }: Props) {
  if (!axes.length) return null;
  const cx = 32;
  const cy = 32;
  const r = 20;

  return (
    <div
      className="viewport-axes absolute bottom-3 left-3 select-none"
      title="Нажмите на ось X / Y / Z для выравнивания камеры"
    >
      <svg width={64} height={64} viewBox="0 0 64 64" className="overflow-visible">
        <circle cx={cx} cy={cy} r={2} fill="#52525b" />
        {axes.map((a) => {
          const x2 = cx + a.x * r;
          const y2 = cy + a.y * r;
          const lx = cx + a.x * (r + 8);
          const ly = cy + a.y * (r + 8);
          const opacity = a.z < -0.25 ? 0.45 : 1;
          return (
            <g key={a.id} opacity={opacity} className="cursor-pointer" onClick={() => onView(AXIS_VIEW[a.id])}>
              <line x1={cx} y1={cy} x2={x2} y2={y2} stroke={a.color} strokeWidth={1.75} strokeLinecap="round" />
              <circle cx={lx} cy={ly} r={6} fill="transparent" />
              <text
                x={lx}
                y={ly}
                fill={a.color}
                fontSize={9}
                fontWeight={700}
                textAnchor="middle"
                dominantBaseline="central"
                className="mono"
              >
                {a.id}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
