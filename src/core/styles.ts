import { css } from 'lit';
/** Premium dark glass: deep graphite, one quiet accent, soft depth. Motion is cheap (transform,
 * opacity, dash offset) and switched off for users who ask the OS for reduced motion. */
export const cardShell = css`
  :host { display: block; --cd-accent: #7cc4ff; }
  ha-card, .card {
    display: block; height: 100%;
    --ha-card-background: transparent; --ha-card-border-width: 0; --ha-card-box-shadow: none;
    background: linear-gradient(165deg, #151c2b 0%, #0c111c 55%, #080b13 100%);
    border: 1px solid rgba(255, 255, 255, 0.07);
    box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.05), 0 10px 30px -12px rgba(0, 0, 0, 0.6);
    border-radius: 20px; padding: 14px; color: #e6ecf5;
    font-family: Inter, Roboto, 'Segoe UI', sans-serif; box-sizing: border-box; overflow: hidden;
    animation: cd-in .5s ease-out both;
  }
  .name { font-size: 11px; letter-spacing: 1.6px; text-transform: uppercase; color: #8d9bb3; font-weight: 500; }
  .muted { color: #5d6778; }
  @keyframes cd-in { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) { *, *::before, *::after { animation: none !important; transition: none !important; } }
`;
export const neonButton = css`
  button.nb {
    background: rgba(255, 255, 255, 0.04); border: 1px solid rgba(255, 255, 255, 0.09);
    color: #c9d4e5; border-radius: 12px; padding: 6px 8px; font: inherit; font-size: 12px; cursor: pointer;
    min-width: 34px; min-height: 30px; transition: background .2s, border-color .2s, box-shadow .2s, transform .1s;
  }
  button.nb:active { transform: scale(.95); }
  button.nb[active] { background: color-mix(in srgb, var(--cd-accent) 22%, transparent); border-color: color-mix(in srgb, var(--cd-accent) 70%, transparent);
    color: #fff; box-shadow: 0 0 14px -4px var(--cd-accent); }
  button.nb:disabled { opacity: 0.35; cursor: default; }
`;
