import { css } from 'lit';
export const cardShell = css`
  :host { display: block; }
  ha-card, .card {
    display: block; height: 100%;
    --ha-card-background: transparent; --ha-card-border-width: 0; --ha-card-box-shadow: none;
    background: linear-gradient(160deg, #0b1e2a, #060a10);
    border: 1px solid rgba(0, 229, 255, 0.25);
    border-radius: 16px; padding: 12px; color: #d8f6ff;
    font-family: Roboto, 'Segoe UI', sans-serif; box-sizing: border-box; overflow: hidden;
  }
  .name { font-size: 12px; letter-spacing: 2px; text-transform: uppercase; color: #8fd8e8; }
  .muted { color: #5b6b78; }
`;
export const neonButton = css`
  button.nb {
    background: rgba(0, 229, 255, 0.08); border: 1px solid rgba(0, 229, 255, 0.35);
    color: #bff4ff; border-radius: 10px; padding: 6px 8px; font: inherit; font-size: 12px; cursor: pointer;
    min-width: 34px; min-height: 30px;
  }
  button.nb[active] { background: rgba(0, 229, 255, 0.25); border-color: #00e5ff; color: #fff; }
  button.nb:disabled { opacity: 0.35; cursor: default; }
`;
