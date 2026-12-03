// Настоящие 3D-игральные кости (6 реальных граней в preserve-3d) с физическим подбросом,
// многоосевым кувырканием, динамической тенью на сукне и золотой вспышкой при дубле.

interface Props {
  dice: [number, number]
  rollSeq: number
  rolling: boolean
  isDouble: boolean
  doubleLabel: string
}

// Углы поворота куба, чтобы ровно нужная грань (1..6) оказалась сверху к игроку
const FACE_ROTATION: Record<number, [number, number]> = {
  1: [0, 0],        // front
  2: [-90, 0],      // top
  3: [0, -90],      // right
  4: [0, 90],       // left
  5: [90, 0],       // bottom
  6: [0, 180],      // back
}

const PIPS: Record<number, number[]> = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
}

function Face({ val, transform }: { val: number; transform: string }) {
  const pips = PIPS[val]
  const isOne = val === 1
  return (
    <div
      data-a11y-swatch="1"
      className="mono-die-face"
      style={{ transform }}
    >
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className="mono-die-cell">
          {pips.includes(i) && (
            <span className={isOne ? 'mono-die-pip mono-die-pip-red' : 'mono-die-pip'} />
          )}
        </span>
      ))}
    </div>
  )
}

function SingleDie3D({
  value,
  rollSeq,
  rolling,
  index,
}: {
  value: number
  rollSeq: number
  rolling: boolean
  index: 0 | 1
}) {
  const [rx, ry] = FACE_ROTATION[value] || [0, 0]
  // На каждый бросок добавляем полные обороты (720°), чтобы куб физически кувыркался по всем осям!
  const spinX = rollSeq * 720 + (index === 1 ? 360 * rollSeq : 0) + rx + (rolling ? 210 : -14)
  const spinY = rollSeq * 720 + (index === 0 ? 360 * rollSeq : 0) + ry + (rolling ? 165 : (index === 0 ? 14 : -14))
  const spinZ = rolling ? (index === 0 ? -28 : 32) : (index === 0 ? -4 : 5)

  return (
    <div className="mono-die-stage">
      {/* Динамическая тень на бархатном столе */}
      <div
        key={`sh-${rollSeq}`}
        className={`mono-die-shadow ${rollSeq > 0 ? 'mono-die-shadow-anim' : ''}`}
      />
      {/* Вертикальная траектория подброса и двойного упругого отскока */}
      <div
        key={`arc-${rollSeq}`}
        className={`mono-die-arc-wrap ${rollSeq > 0 ? (index === 0 ? 'mono-die-arc-a' : 'mono-die-arc-b') : ''}`}
      >
        <div
          className="mono-die-cube"
          style={{
            transform: `rotateX(${spinX}deg) rotateY(${spinY}deg) rotateZ(${spinZ}deg)`,
          }}
        >
          <Face val={1} transform="translateZ(var(--die-half))" />
          <Face val={6} transform="rotateY(180deg) translateZ(var(--die-half))" />
          <Face val={3} transform="rotateY(90deg) translateZ(var(--die-half))" />
          <Face val={4} transform="rotateY(-90deg) translateZ(var(--die-half))" />
          <Face val={2} transform="rotateX(90deg) translateZ(var(--die-half))" />
          <Face val={5} transform="rotateX(-90deg) translateZ(var(--die-half))" />
        </div>
      </div>
    </div>
  )
}

export default function MonopolyDice3D({ dice, rollSeq, rolling, isDouble, doubleLabel }: Props) {
  return (
    <div className="relative flex flex-col items-center justify-center select-none" data-testid="monopoly-dice-3d">
      <style>{`
        .mono-dice-bowl {
          --die-size: 52px;
          --die-half: 26px;
        }
        @media (min-width: 640px) {
          .mono-dice-bowl {
            --die-size: 60px;
            --die-half: 30px;
          }
        }
        .mono-die-stage {
          position: relative;
          width: var(--die-size);
          height: var(--die-size);
          perspective: 680px;
        }
        .mono-die-arc-wrap {
          width: 100%;
          height: 100%;
          transform-style: preserve-3d;
        }
        .mono-die-arc-a {
          animation: monoDieArcA 740ms cubic-bezier(0.22, 0.9, 0.35, 1) forwards;
        }
        .mono-die-arc-b {
          animation: monoDieArcB 780ms cubic-bezier(0.22, 0.9, 0.35, 1) forwards;
        }
        @keyframes monoDieArcA {
          0%   { transform: translate3d(-12px, 0px, 0) scale(1); }
          32%  { transform: translate3d(-4px, -46px, 34px) scale(1.16); }
          68%  { transform: translate3d(2px, 2px, 0) scale(0.95); }
          82%  { transform: translate3d(0px, -13px, 10px) scale(1.04); }
          100% { transform: translate3d(0px, 0px, 0) scale(1); }
        }
        @keyframes monoDieArcB {
          0%   { transform: translate3d(12px, 0px, 0) scale(1); }
          36%  { transform: translate3d(6px, -52px, 38px) scale(1.18); }
          72%  { transform: translate3d(-2px, 2px, 0) scale(0.95); }
          85%  { transform: translate3d(0px, -11px, 8px) scale(1.03); }
          100% { transform: translate3d(0px, 0px, 0) scale(1); }
        }
        .mono-die-shadow {
          position: absolute;
          left: 50%;
          bottom: -10px;
          width: 88%;
          height: 14px;
          transform: translateX(-50%);
          border-radius: 9999px;
          background: radial-gradient(ellipse at center, rgba(0, 0, 0, 0.58) 0%, rgba(0, 0, 0, 0) 72%);
          pointer-events: none;
        }
        .mono-die-shadow-anim {
          animation: monoDieShadow 760ms ease-out forwards;
        }
        @keyframes monoDieShadow {
          0%   { transform: translateX(-50%) scale(1); opacity: 0.7; }
          35%  { transform: translateX(-50%) scale(0.45); opacity: 0.22; }
          70%  { transform: translateX(-50%) scale(1.08); opacity: 0.8; }
          84%  { transform: translateX(-50%) scale(0.75); opacity: 0.45; }
          100% { transform: translateX(-50%) scale(1); opacity: 0.7; }
        }
        .mono-die-cube {
          position: relative;
          width: 100%;
          height: 100%;
          transform-style: preserve-3d;
          transition: transform 740ms cubic-bezier(0.18, 0.89, 0.28, 1.06);
          will-change: transform;
        }
        .mono-die-face {
          position: absolute;
          inset: 0;
          border-radius: 13px;
          background: linear-gradient(145deg, #fffef9 0%, #f7edd9 55%, #e6d4b2 100%);
          border: 1.5px solid rgba(180, 122, 24, 0.65);
          box-shadow:
            inset 0 2px 4px rgba(255, 255, 255, 0.95),
            inset 0 -3px 6px rgba(146, 98, 22, 0.25),
            0 1px 2px rgba(0, 0, 0, 0.25);
          padding: 7px;
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          grid-template-rows: repeat(3, 1fr);
          gap: 2px;
          backface-visibility: hidden;
        }
        .mono-die-cell {
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .mono-die-pip {
          width: 9px;
          height: 9px;
          border-radius: 9999px;
          background: radial-gradient(circle at 35% 35%, #334155 0%, #0f172a 70%);
          box-shadow: inset 0 1.5px 2px rgba(0, 0, 0, 0.65), 0 0.5px 0 rgba(255, 255, 255, 0.75);
        }
        .mono-die-pip-red {
          width: 13px;
          height: 13px;
          background: radial-gradient(circle at 35% 35%, #fb7185 0%, #be123c 72%);
          box-shadow: inset 0 1.5px 2.5px rgba(88, 5, 25, 0.6), 0 0 6px rgba(225, 29, 72, 0.35);
        }
        @keyframes monoDoubleRing {
          0%   { transform: scale(0.75); opacity: 0.9; }
          100% { transform: scale(1.45); opacity: 0; }
        }
        .mono-double-ring {
          animation: monoDoubleRing 950ms ease-out forwards;
        }
      `}</style>

      {/* Бархатная круглая чаша-подиум для броска 3D-костей */}
      <div
        data-a11y-swatch="1"
        className={`mono-dice-bowl relative px-7 py-5 sm:px-9 sm:py-6 rounded-full border-2 flex items-center justify-center gap-5 sm:gap-7 shadow-2xl transition-colors duration-300 ${
          isDouble && !rolling
            ? 'border-amber-300 bg-gradient-to-b from-emerald-900/90 via-teal-950/95 to-slate-950 shadow-amber-400/30'
            : 'border-amber-500/45 bg-gradient-to-b from-[#0d322e]/90 via-[#082220]/95 to-[#051516] shadow-black/50'
        }`}
      >
        {/* Внутренний золотой ободок арены */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-1.5 rounded-full border border-amber-400/25"
        />

        {/* Вспышка при дубле */}
        {isDouble && !rolling && (
          <div
            key={`dbl-${rollSeq}`}
            aria-hidden="true"
            className="mono-double-ring pointer-events-none absolute inset-0 rounded-full border-2 border-amber-300"
          />
        )}

        <SingleDie3D value={dice[0]} rollSeq={rollSeq} rolling={rolling} index={0} />
        <SingleDie3D value={dice[1]} rollSeq={rollSeq} rolling={rolling} index={1} />
      </div>

      {/* Значок суммы / Дубля под чашей */}
      <div className="mt-2.5 h-6 flex items-center justify-center gap-2">
        {!rolling && rollSeq > 0 && (
          <span className="px-2.5 py-0.5 rounded-full bg-slate-950/80 border border-amber-400/35 text-[11px] font-mono font-bold text-amber-200">
            {dice[0]} + {dice[1]} = {dice[0] + dice[1]}
          </span>
        )}
        {isDouble && !rolling && (
          <span className="px-2.5 py-0.5 rounded-full bg-gradient-to-r from-amber-300 to-yellow-400 text-slate-950 text-[11px] font-black shadow-md shadow-amber-400/30 animate-bounce">
            ✨ {doubleLabel}
          </span>
        )}
      </div>
    </div>
  )
}
