import { DialogButton } from "@decky/ui";

export const accents = [
  ["lavender", "#b6baff"],
  ["mint", "#88e0bf"],
  ["peach", "#ffba94"],
  ["sky", "#8fd5ff"],
  ["pink", "#ffaacb"],
] as const;

const glyphs = {
  compare: "M0 1h5v10H0zm1 1v8h3V2zm6-1h5v10H7zm1 1v8h3V2z",
  screen: "M0 1h12v8H7v1h2v1H3v-1h2V9H0zm1 1v6h10V2z",
  external: "M6 1h5v5H9V4H8v1H7v1H6v1H5V5h1V4h1V3H6zM1 3h3v1H2v6h6V8h1v3H1z",
  apply: "M1 6h2v2h2V6h2V4h2V2h2v3H9v2H7v2H5v2H3V9H1z",
  search: "M2 1h5v1h1v1h1v4H8v1h1v1h1v1h1v2H9v-1H8v-1H7V9H3V8H2V7H1V2h1zm1 2v4h4V3z",
  sources: "M1 1h10v2H1zm0 4h10v2H1zm0 4h10v2H1z",
  privacy: "M4 0h4v1h1v4h2v6H1V5h2V1h1zm1 2v3h2V2zm0 5v2h2V7z",
  expand: "M4 1h2v2h2v2h2v2H8v2H6v2H4V9h1V7h2V5H5V3H4z",
  collapse: "M1 4h2v1h2v2h2V5h2V4h2v2H9v2H7v2H5V8H3V6H1z",
  add: "M5 1h2v4h4v2H7v4H5V7H1V5h4z",
  refresh: "M3 1h5v1h1V1h2v5H6V4h2V3H3v2H1V3h2zM1 6h5v2H4v1h5V7h2v2H9v2H4v-1H3v1H1z",
  settings: "M1 2h2V1h2v1h6v1H5v1H3V3H1zM1 6h6V5h2v1h2v1H9v1H7V7H1zM1 10h3V9h2v1h5v1H6v1H4v-1H1z",
  sort: "M1 1h10v2H1zM1 5h7v2H1zM1 9h4v2H1z",
};

export function pixelLabel(icon: keyof typeof glyphs, label: string) {
  return (
    <span className="dt-pixel-label">
      <svg aria-hidden="true" width="16" height="16" viewBox="0 0 12 12" shapeRendering="crispEdges">
        <path fillRule="evenodd" fill="currentColor" d={glyphs[icon]} />
      </svg>
      <span>{label}</span>
    </span>
  );
}

export function PixelSwitch({ label, checked, onChange, disabled = false }: {
  label: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <DialogButton
      className="dt-switch"
      noFocusRing
      disabled={disabled}
      {...{role: "switch", "aria-checked": checked, "aria-label": label}}
      onClick={() => { if (!disabled) onChange(!checked); }}
    >
      <span className="dt-switch-row">
        <span>{label}</span>
        <span aria-hidden="true" className="dt-slider" data-on={checked} />
      </span>
    </DialogButton>
  );
}

export function PixelDeck() {
  return (
    <svg aria-hidden="true" width="72" height="32" viewBox="0 0 72 32" shapeRendering="crispEdges">
      <path fill="#141317" d="M5 2h3V0h8v2h40V0h8v2h3v2h3v3h2v20h-2v3h-3v2h-8v-2H13v2H5v-2H2v-3H0V7h2V4h3z"/>
      <path fill="#777681" d="M5 3h62v2h2v2h1v19h-2v2h-7v-2H11v2H4v-2H2V7h1V5h2z"/>
      <path fill="#3a393f" d="M5 5h62v2h2v20h-2v2h-7v-2H12v2H5v-2H3V7h2z"/>
      <path fill="#161519" d="M14 4h44v23H14z"/>
      <path fill="var(--dt-ink)" d="M16 6h40v19H16z"/>
      <path fill="#fff3df" d="M18 11h2V9h4v2h2v1h-8zm28-2h2V8h3v1h2v1h-7z"/>
      <path fill="#293642" opacity=".55" d="M16 17h3v-2h2v-2h2v2h2v2h2v2h6v2h8v-2h3v-2h2v-2h2v-2h2v2h2v2h4v8H16z"/>
      <path fill="#27333d" d="M16 18h3v2h4v-2h2v-2h2v-2h2v2h2v2h2v2h2v2h3v-2h2v-2h2v-2h2v2h2v2h3v2h3v-2h4v5H16z"/>
      <path fill="#fff3df" d="M25 16h2v-2h2v2h2v1h-6zm15 2h2v-2h2v2h2v1h-6z"/>
      <path fill="#e83f59" d="M31 10h1V9h3v1h2V9h3v1h1v4h-2v2h-2v2h-2v-2h-2v-2h-2z"/>
      <path fill="#ff9b9e" d="M32 10h2v1h-2z"/>
      <g fill="#18171c">
        <path d="M7 7h3v2h2v3h-2v2H7v-2H5V9h2zm-2 10h7v7H5zm55 0h7v7h-7z"/>
        <path d="M62 6h3v3h-3zm-3 3h3v3h-3zm6 0h3v3h-3zm-3 3h3v3h-3z"/>
      </g>
      <path fill="#61606b" d="M6 18h5v5H6zm55 0h5v5h-5z"/>
      <path fill="#aaa9b4" d="M6 18h5v1H6zm55 0h5v1h-5zM8 7h1v2H8zm55 0h1v1h-1z"/>
    </svg>
  );
}
