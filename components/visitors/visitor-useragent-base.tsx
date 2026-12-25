import flags from "react-phone-number-input/flags";

import { COUNTRIES } from "@/lib/constants";

import UAIcon from "../user-agent-icon";

function decodeCity(city: string) {
  try {
    return decodeURIComponent(city);
  } catch (e) {
    // If decoding fails, return the original string
    return city;
  }
}

// Modified for CyntrolX Docs (2026-11-14): flags are bundled SVGs (the same
// set the phone input uses) instead of images from a hosted flag service.
function CountryFlag({ country }: { country: string }) {
  const Flag = flags[country as keyof typeof flags];
  if (!Flag) return null;
  return (
    <span className="inline-flex h-3 w-4 overflow-hidden">
      <Flag title={COUNTRIES[country] ?? country} />
    </span>
  );
}

export default function VisitorUserAgentBase({
  userAgent,
}: {
  userAgent: {
    device: string;
    browser: string;
    os: string;
    country?: string;
    city?: string;
  };
}) {
  const { device, browser, os, country, city } = userAgent;

  return (
    <div>
      <div className="pb-0.5 pl-0.5 md:pb-1 md:pl-1">
        {city && country ? (
          <div className="flex items-center">
            <div className="flex items-center gap-x-1 px-1">
              <CountryFlag country={country} />
              <span>{decodeCity(city)},</span>
              <span>{COUNTRIES[country]}</span>
            </div>
          </div>
        ) : null}
      </div>
      <div className="pb-0.5 pl-0.5 md:pb-1 md:pl-1">
        <div className="flex items-center">
          <div className="flex items-center gap-x-1 px-1">
            <UAIcon display={device} type="devices" className="size-4" />{" "}
            {device},
          </div>
          <div className="flex items-center gap-x-1 px-1">
            <UAIcon display={browser} type="browsers" className="size-4" />{" "}
            {browser},
          </div>
          <div className="flex items-center gap-x-1 px-1">
            <UAIcon display={os} type="os" className="size-4" /> {os}
          </div>
        </div>
      </div>
    </div>
  );
}
