import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/** shadcn/ui class-name utility combining clsx and tailwind-merge. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}

const PHOTO_FILE = /[A-Za-z0-9_-]+\.(?:jpe?g|png|webp|heic)/gi;

/**
 * Plain language on screen: replace raw photo file names in text with "the site photo".
 * The file name stays in the data and in the exported Reonic report.
 */
export function plainPhotoText(text: string): string {
  return text
    .replace(/\(\s*[A-Za-z0-9_-]+\.(?:jpe?g|png|webp|heic)\s*\)/gi, "")
    .replace(new RegExp(`\\bPhoto\\s+${PHOTO_FILE.source}`, "gi"), "The site photo")
    .replace(PHOTO_FILE, "the site photo")
    .replace(/\s{2,}/g, " ")
    .trim();
}
