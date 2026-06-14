/**
 * Static paper backdrop for "The Docket" aesthetic: ruled ledger lines, a soft
 * page-edge vignette, and an SVG grain overlay. No animation, no canvas — a
 * fixed full-screen surface must stay cheap (baseline-ui performance rules).
 */
export default function PaperBackdrop() {
  return (
    <div
      aria-hidden
      className="pointer-events-none fixed inset-0 paper-grain"
      style={{ zIndex: "var(--z-base)" }}
    >
      {/* Grain via inline SVG fractal noise, very low opacity. */}
      <svg className="size-full opacity-[0.04]">
        <filter id="docket-noise">
          <feTurbulence
            type="fractalNoise"
            baseFrequency="0.8"
            numOctaves="2"
            stitchTiles="stitch"
          />
          <feColorMatrix type="saturate" values="0" />
        </filter>
        <rect width="100%" height="100%" filter="url(#docket-noise)" />
      </svg>
      {/* Page-edge vignette to lift the content column off the paper. */}
      <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_55%,color-mix(in_srgb,var(--ink)_8%,transparent))]" />
    </div>
  );
}
