// CyntrolX Docs: the "Redirecting to CyntrolX…" screen shown while /login
// hands the browser to the identity provider. Same screen as CyntrolX Sign and
// the console: centred wordmark, spinner, one status line and the trust row,
// on the CyntrolX guilloche under a radial mask.
//
// The guilloche (public/cyntrolx/cyntrolx-guilloche-*.svg) is original
// CyntrolX artwork, drawn from a formula by scripts/gen-guilloche.mjs
// (`node scripts/gen-guilloche.mjs public/cyntrolx`). Its faintness is built
// into the SVG, so no opacity or filter is added here.
import type { CSSProperties } from "react";

import { ProductWordmark } from "@/components/shared/product-wordmark";

import { TrustLinks } from "./trust-links";

const MASK = "radial-gradient(#fff 0%, transparent 80%)";

const GUILLOCHE_FRAME: CSSProperties = { mask: MASK, WebkitMask: MASK };

const GUILLOCHE: CSSProperties = {
  left: "50%",
  top: "50%",
  transform: "translate(-50%, -50%)",
  width: "max(1600px, 120vw)",
  aspectRatio: "4 / 3",
};

export function RedirectScreen({
  status = "Redirecting to CyntrolX…",
}: {
  status?: string;
}) {
  return (
    <div className="relative isolate flex min-h-screen w-full flex-col items-center overflow-hidden bg-background px-4 pb-[22px] pt-7 text-foreground">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 overflow-hidden"
        style={GUILLOCHE_FRAME}
      >
        <div
          className="absolute bg-[url('/cyntrolx/cyntrolx-guilloche-light.svg')] bg-[length:100%_100%] bg-center bg-no-repeat dark:bg-[url('/cyntrolx/cyntrolx-guilloche-dark.svg')]"
          style={GUILLOCHE}
        />
      </div>

      <div className="my-auto flex flex-col items-center gap-[26px] py-10 text-center">
        <ProductWordmark />
        <span
          aria-hidden="true"
          data-cx-spinner=""
          className="block h-[30px] w-[30px] animate-[spin_0.9s_linear_infinite] rounded-full border-2 border-[#191724]/15 border-t-[#713dff] motion-reduce:animate-none dark:border-white/15 dark:border-t-[#b59cf0]"
        />
        <p
          role="status"
          aria-live="polite"
          className="m-0 min-h-[1.5em] text-[14.5px] leading-[1.5] text-muted-foreground"
        >
          {status}
        </p>
        <noscript>
          <p className="m-0 text-[13px] text-muted-foreground">
            Sign-in needs JavaScript. Turn it on and reload this page.
          </p>
        </noscript>
      </div>

      <footer className="w-full">
        <TrustLinks className="justify-center" />
      </footer>
    </div>
  );
}
