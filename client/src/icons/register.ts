import { addCollection } from "@iconify/react";
import solar from "@iconify-json/solar/icons.json";

/** Solar bold-duotone icons used in the app. Kept as a short list so we ship offline, not the full 9k set. */
export const iconNames = [
  "cloud-upload-bold-duotone",
  "upload-minimalistic-bold-duotone",
  "document-text-bold-duotone",
  "file-bold-duotone",
  "trash-bin-trash-bold-duotone",
  "check-circle-bold-duotone",
  "close-circle-bold-duotone",
  "danger-triangle-bold-duotone",
  "info-circle-bold-duotone",
  "arrow-right-bold-duotone",
  "arrow-left-bold-duotone",
  "alt-arrow-down-bold-duotone",
  "alt-arrow-left-bold-duotone",
  "alt-arrow-right-bold-duotone",
  "magic-stick-3-bold-duotone",
  "gallery-add-bold-duotone",
  "gallery-bold-duotone",
  "refresh-bold-duotone",
  "restart-bold-duotone",
  "download-minimalistic-bold-duotone",
  "lock-keyhole-bold-duotone",
  "lock-keyhole-unlocked-bold-duotone",
  "verified-check-bold-duotone",
  "pen-new-square-bold-duotone",
  "users-group-rounded-bold-duotone",
  "camera-bold-duotone",
  "clapperboard-bold-duotone",
  "palette-bold-duotone",
  "notes-bold-duotone",
  "folder-with-files-bold-duotone",
  "widget-2-bold-duotone",
  "eye-bold-duotone",
  "magnifer-zoom-in-bold-duotone",
  "magnifer-zoom-out-bold-duotone",
  "magnifer-bold-duotone",
  "play-circle-bold-duotone",
  "map-point-bold-duotone",
  "user-bold-duotone",
  "checklist-minimalistic-bold-duotone",
  "chat-round-dots-bold-duotone",
  "shop-2-bold-duotone",
  "box-bold-duotone",
  "videocamera-record-bold-duotone",
  "pause-circle-bold-duotone",
  "bill-list-bold-duotone",
  "wallet-money-bold-duotone",
] as const;

export type IconName = (typeof iconNames)[number];

type SolarIcon = (typeof solar.icons)[keyof typeof solar.icons];
const catalog = solar.icons as Record<string, SolarIcon>;
const picked: Record<string, SolarIcon> = {};
for (const name of iconNames) {
  const icon = catalog[name];
  if (icon) picked[name] = icon;
}

addCollection({
  prefix: "solar",
  icons: picked,
  width: solar.width,
  height: solar.height,
});
