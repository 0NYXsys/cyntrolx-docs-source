// CyntrolX Docs: sign-in illustration. A document travels through a
// controlled link to a viewer, and attention per page comes back as evidence.
// It is an illustration (labelled as such), not live data. The panel stays dark
// in both themes, like the console's diagram canvas.

const BARS = [72, 58, 64, 41, 88, 35, 52, 30, 46, 27, 61, 22];

const CONTROLS = [
  { label: "Expires 30 Nov 2026", tone: "violet" },
  { label: "E-mail verified", tone: "mint" },
  { label: "Downloads off", tone: "violet" },
  { label: "Watermark on", tone: "violet" },
] as const;

export function LoginIllustration() {
  return (
    <aside
      aria-hidden="true"
      className="relative hidden overflow-hidden border-l border-white/[0.06] bg-[#0b0a12] text-[#f1edf9] lg:flex lg:flex-col lg:justify-center"
    >
      {/* a single soft glow at the top */}
      <div className="pointer-events-none absolute -right-48 -top-56 h-[760px] w-[900px] rounded-full bg-[radial-gradient(#6e3cbc40,transparent_62%)]" />

      <div className="relative mx-auto w-full max-w-[560px] px-10">
        <svg
          viewBox="0 0 560 120"
          className="mb-2 w-full"
          role="presentation"
          fill="none"
        >
          <defs>
            <linearGradient id="cx-wire" x1="0" x2="1">
              <stop offset="0" stopColor="#713dff" stopOpacity=".2" />
              <stop offset=".5" stopColor="#b28fff" stopOpacity=".7" />
              <stop offset="1" stopColor="#81dbc4" stopOpacity=".5" />
            </linearGradient>
          </defs>
          {/* document stack */}
          <g transform="translate(18 24)">
            <rect x="10" y="0" width="58" height="72" rx="6" fill="#17131f" stroke="#ffffff1a" />
            <rect x="5" y="5" width="58" height="72" rx="6" fill="#191523" stroke="#ffffff1f" />
            <rect x="0" y="10" width="58" height="72" rx="6" fill="#1d1829" stroke="#ffffff2e" />
            <rect x="10" y="24" width="38" height="3" rx="1.5" fill="#b2a9c5" opacity=".5" />
            <rect x="10" y="32" width="30" height="3" rx="1.5" fill="#b2a9c5" opacity=".35" />
            <rect x="10" y="40" width="34" height="3" rx="1.5" fill="#b2a9c5" opacity=".35" />
            <text x="8" y="70" fill="#b2a9c5" fontSize="8" fontFamily="ui-monospace, monospace">PDF · 12p</text>
          </g>
          {/* wire: document -> link -> viewer */}
          <path id="cx-route" d="M90 66 C 170 66, 190 60, 280 60 S 400 66, 470 66" stroke="url(#cx-wire)" strokeWidth="1.5" strokeDasharray="4 5" />
          <circle r="3.5" fill="#c6a4f2" className="cx-anim">
            <animateMotion dur="3.6s" repeatCount="indefinite" rotate="auto">
              <mpath href="#cx-route" />
            </animateMotion>
          </circle>
          {/* link node */}
          <g transform="translate(252 40)">
            <rect width="56" height="40" rx="7" fill="#120f1c" stroke="#713dff" strokeOpacity=".7" />
            <path d="M22 20h12M19 15.5a4.5 4.5 0 0 0 0 9h3M37 15.5a4.5 4.5 0 0 1 0 9h-3" stroke="#c6a4f2" strokeWidth="1.6" strokeLinecap="round" />
          </g>
          {/* viewer node */}
          <g transform="translate(470 42)">
            <circle cx="24" cy="24" r="23" fill="#120f1c" stroke="#81dbc4" strokeOpacity=".6" />
            <circle cx="24" cy="19" r="6" stroke="#81dbc4" strokeWidth="1.6" />
            <path d="M13 35c2.5-5 6.5-7 11-7s8.5 2 11 7" stroke="#81dbc4" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="24" cy="24" r="23" stroke="#81dbc4" className="cx-anim cx-ring" />
          </g>
        </svg>

        {/* link card */}
        <div className="rounded-[12px] border border-white/10 bg-[#120f1c]/85 p-5 shadow-[0_24px_60px_#0006] backdrop-blur">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-[0.13em] text-[#b59cf0]">
                Shared link
              </p>
              <p className="mt-1 truncate font-mono text-[13px] text-[#f1edf9]">
                docs.example.com/view/cm3k9x2v40001
              </p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[#81dbc4]/30 bg-[#81dbc4]/10 px-2.5 py-1 text-[11px] text-[#81dbc4]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#81dbc4]" />
              Active
            </span>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            {CONTROLS.map((c) => (
              <span
                key={c.label}
                className={
                  c.tone === "mint"
                    ? "rounded-[5px] border border-[#81dbc4]/25 px-2 py-1 text-[11px] text-[#81dbc4]"
                    : "rounded-[5px] border border-white/10 bg-white/[0.03] px-2 py-1 text-[11px] text-[#d9d3e6]"
                }
              >
                {c.label}
              </span>
            ))}
          </div>
        </div>

        {/* attention per page */}
        <div className="mt-4 rounded-[12px] border border-white/10 bg-[#0d0b15] p-5">
          <div className="flex items-baseline justify-between">
            <p className="text-[10px] font-semibold uppercase tracking-[0.13em] text-[#b59cf0]">
              Time per page
            </p>
            <p className="font-mono text-[11px] text-[#9a91ad]">12 pages · 1 visitor</p>
          </div>
          <div className="mt-4 flex h-24 items-end gap-[6px]">
            {BARS.map((h, i) => (
              <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-1.5">
                <div
                  className="w-full rounded-t-[3px] bg-gradient-to-t from-[#713dff] to-[#b28fff]"
                  style={{ height: `${h}%`, opacity: 0.45 + h / 180 }}
                />
                <span className="font-mono text-[9px] text-[#6f6880]">{i + 1}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="mt-5 text-[11px] text-[#6f6880]">Illustration</p>
      </div>
    </aside>
  );
}
