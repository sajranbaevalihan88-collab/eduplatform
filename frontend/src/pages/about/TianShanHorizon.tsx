/**
 * Subtle 3-layer SVG Tian Shan mountain ridge silhouette divider.
 * Pure vector, zero JS runtime overhead, reinforces Kyrgyzstan identity cleanly.
 */
export function TianShanHorizon({ flip = false }: { flip?: boolean }) {
  return (
    <div
      className={`ec-mountain-divider ${flip ? 'is-flip' : ''}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 1440 110" preserveAspectRatio="none" className="ec-mountain-svg">
        {/* Distant snow-line ridge */}
        <path
          d="M0 95 L130 58 L255 76 L410 30 L565 64 L710 22 L875 56 L1040 18 L1215 62 L1340 42 L1440 68 L1440 110 L0 110 Z"
          fill="rgba(220, 160, 46, 0.07)"
        />
        {/* Mid mountain crest with subtle gold rim */}
        <path
          d="M0 98 L190 64 L340 82 L515 44 L675 72 L840 36 L1010 74 L1175 40 L1320 70 L1440 54 L1440 110 L0 110 Z"
          fill="rgba(14, 21, 38, 0.65)"
          stroke="rgba(220, 160, 46, 0.22)"
          strokeWidth="1"
        />
        {/* Foreground slate ridge */}
        <path
          d="M0 102 L150 84 L320 96 L490 70 L660 92 L845 66 L1045 92 L1230 74 L1440 90 L1440 110 L0 110 Z"
          fill="#070a11"
        />
      </svg>
    </div>
  )
}
