// Modified for CyntrolX Docs (2026-11-14): unknown browsers and systems get a
// local icon instead of an image from a third-party site.
import {
  AppWindowIcon,
  Gamepad2Icon,
  GlobeIcon,
  MonitorIcon,
  SmartphoneIcon,
  TabletSmartphoneIcon,
  TvIcon,
  WatchIcon,
} from "lucide-react";

import { Apple, Chrome, Safari } from "@/components/ui/devices";

export default function UAIcon({
  display,
  type,
  className,
}: {
  display: string;
  type: "devices" | "browsers" | "os";
  className: string;
}) {
  if (type === "devices") {
    switch (display) {
      case "Desktop":
        return <MonitorIcon className={className} />;
      case "Mobile":
        return <SmartphoneIcon className={className} />;
      case "Tablet":
        return <TabletSmartphoneIcon className={className} />;
      case "Wearable":
        return <WatchIcon className={className} />;
      case "Console":
        return <Gamepad2Icon className={className} />;
      case "Smarttv":
        return <TvIcon className={className} />;
      default:
        return <MonitorIcon className={className} />;
    }
  } else if (type === "browsers") {
    if (display === "Chrome") {
      return <Chrome className={className} />;
    } else if (display === "Safari" || display === "Mobile Safari") {
      return <Safari className={className} />;
    } else {
      return <GlobeIcon className={className} aria-label={display} />;
    }
  } else if (type === "os") {
    if (display === "Mac OS" || display === "iOS") {
      return <Apple className="-mx-1 h-5 w-5" />;
    } else {
      return <AppWindowIcon className={className} aria-label={display} />;
    }
  } else {
    return <GlobeIcon className={className} aria-label={display} />;
  }
}
