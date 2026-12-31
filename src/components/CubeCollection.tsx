import { useLayoutEffect, useState } from 'react';
import { Boxes, Check, ChevronRight, Rotate3D } from 'lucide-react';
import { CubeStyleId, STYLE_IDS, STYLES } from '../engine/cubeStyles';

interface CollectionProps {
  current: CubeStyleId;
  onPreview: (id: CubeStyleId, angle: number) => void;
  onClose: (id?: CubeStyleId) => void;
}

export function CollectionButton({ current, onClick, compact = false }: {
  current: CubeStyleId;
  onClick: () => void;
  compact?: boolean;
}) {
  return (
    <button type="button" onClick={onClick} className="collection-button pointer-events-auto"
      aria-haspopup="dialog" aria-label="Cube Collection">
      <Boxes size={19} aria-hidden />
      <span>Cube Collection{!compact && <small>{STYLES[current].name}</small>}</span>
      <ChevronRight size={16} aria-hidden />
    </button>
  );
}

// Small static swatches use the same palette without allocating more WebGL contexts.
function Swatch({ id }: { id: CubeStyleId }) {
  const { color, inner, centerRadius, edgeRadius } = STYLES[id];
  const inset = id === 'original' ? 1.3 : 0.5;
  return (
    <svg viewBox="0 0 60 64" className="swatch" aria-hidden>
      {([
        ['matrix(.9 .4 0 1 3 16)', color.green],
        ['matrix(.9 -.4 0 1 30 28)', color.red],
        ['matrix(.9 -.4 .9 .4 3 16)', color.white],
      ] as const).map(([transform, fill]) => (
        <g key={fill} transform={transform}>
          <rect width="30" height="30" fill={inner} rx="1.4" />
          {Array.from({ length: 9 }, (_, i) => (
            <rect key={i} x={10 * (i % 3) + inset} y={10 * Math.floor(i / 3) + inset}
              width={10 - 2 * inset} height={10 - 2 * inset} fill={fill}
              rx={i === 4 ? centerRadius * 10 : i % 2 ? edgeRadius * 7 : 1.1} />
          ))}
        </g>
      ))}
    </svg>
  );
}

export function CubeCollection({ current, onPreview, onClose }: CollectionProps) {
  const [draft, setDraft] = useState(current);
  const [angle, setAngle] = useState(25);
  const style = STYLES[draft];
  useLayoutEffect(() => onPreview(draft, angle), [draft, angle, onPreview]);

  return (
    <section className="collection" role="dialog" aria-modal="true" aria-labelledby="collection-title">
      <header>
        <Boxes aria-hidden size={25} />
        <h1 id="collection-title">Cube Collection</h1>
      </header>
      <div className="collection-caption" aria-live="polite">
        <span>{draft === 'original' ? 'Default' : 'Inspired by'}</span>
        <h2>{style.name}</h2>
        <p>{style.detail}</p>
      </div>
      <div className="collection-panel">
        <div className="collection-list" role="group" aria-label="Cube styles">
          {STYLE_IDS.map(id => (
            <button key={id} type="button" data-style={id} autoFocus={id === current}
              aria-pressed={draft === id} onClick={() => setDraft(id)}>
              <Swatch id={id} />
              <span>{STYLES[id].name}<small>{STYLES[id].finish}</small></span>
              {id === draft && <Check size={18} aria-hidden />}
            </button>
          ))}
        </div>
        <label className="inspect-angle">
          <Rotate3D aria-hidden size={18} />
          Preview turn
          <input type="range" min="0" max="75" value={angle}
            onChange={event => setAngle(Number(event.target.value))} />
          <span>{angle}°</span>
        </label>
        <footer>
          <button type="button" onClick={() => onClose()}>Cancel</button>
          <button type="button" onClick={() => onClose(draft)}>Use cube</button>
        </footer>
      </div>
    </section>
  );
}
