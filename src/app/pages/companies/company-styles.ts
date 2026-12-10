/** Shared look of the company pages (same family as the venue panel). */
export const COMPANY_STYLES = `
  .co{max-width:1100px;margin:0 auto;padding:clamp(18px,3vw,32px) clamp(12px,2vw,24px) 64px;color:#eafffb}
  .co__hero{display:grid;gap:6px;margin-bottom:16px}
  .co__kicker{font-size:.75rem;letter-spacing:.14em;text-transform:uppercase;color:#5ef1d6;font-weight:800}
  .co h1{margin:0;font-size:clamp(1.7rem,3vw,2.4rem);letter-spacing:-.03em}
  .co__muted{color:#a9cfd2;margin:0}
  .co__card{display:grid;gap:12px;padding:16px 18px;margin-bottom:14px;border:1px solid rgba(90,206,189,.22);border-radius:16px;background:rgba(2,29,39,.46)}
  .co__card h2{margin:0;font-size:1.1rem}
  .co__fields{display:grid;grid-template-columns:repeat(auto-fit,minmax(220px,1fr));gap:10px}
  .co__fields label{display:grid;gap:5px;font-weight:700;font-size:.88rem}
  .co__fields .co__wide{grid-column:1/-1}
  .co__fields input,.co__fields select,.co__fields textarea{font:inherit;font-weight:400;padding:.55rem .7rem;border-radius:10px;border:1px solid rgba(96,176,182,.45);background:rgba(3,22,32,.8);color:#eafffb}
  .co__row{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;padding:10px 0;border-top:1px solid rgba(90,206,189,.14)}
  .co__row:first-of-type{border-top:0}
  .co__actions{display:flex;flex-wrap:wrap;gap:8px}
  .co__badge{display:inline-flex;align-items:center;gap:4px;padding:2px 9px;border-radius:999px;font-size:.75rem;font-weight:800;background:rgba(122,229,197,.14);color:#7ae5c5}
  .co__badge--wait{background:rgba(252,211,77,.14);color:#fcd34d}
  .co__error{color:#fca5a5;margin:0}
  .co__ok{color:#7ae5c5;margin:0}
  .co__tabs{display:flex;gap:6px;overflow-x:auto;margin:0 0 14px;padding:4px;border:1px solid rgba(90,206,189,.22);border-radius:14px;background:rgba(2,29,39,.46)}
  .co__tab{flex:0 0 auto;min-height:40px;padding:8px 14px;border:0;border-radius:10px;background:transparent;color:#cfe9ea;font:inherit;font-weight:700;cursor:pointer}
  .co__tab.is-active{background:#22d3b8;color:#04211f}
  .co__tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px}
  .co__tile{display:grid;gap:3px;padding:12px 14px;border:1px solid rgba(90,206,189,.22);border-radius:12px;background:rgba(2,29,39,.46)}
  .co__tile span{font-size:.8rem;color:#a9cfd2}.co__tile strong{font-size:1.5rem}
  .co__table{width:100%;border-collapse:collapse;font-size:.9rem}
  .co__table th,.co__table td{padding:8px 6px;text-align:left;border-bottom:1px solid rgba(90,206,189,.14)}
  .co__table td.num,.co__table th.num{text-align:right;font-variant-numeric:tabular-nums}
  a{color:#5ef1d6}
`;
