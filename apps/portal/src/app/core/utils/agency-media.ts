const publicBucketSegment = "/object/public/agency-media/";

/** Recognizes this bucket with either the relative gateway or an absolute Storage URL. */
export function listingMediaPath(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const pathname = new URL(url, "https://viajes.invalid").pathname;
    const at = pathname.indexOf(publicBucketSegment);
    if (at < 0) return null;
    const path = decodeURIComponent(
      pathname.slice(at + publicBucketSegment.length),
    );
    return isManagedPhotoPath(path) ? path : null;
  } catch {
    return null;
  }
}

export function isManagedPhotoPath(path: string): boolean {
  return /^[a-f0-9-]{36}\/[a-f0-9-]{36}\.(jpg|png|webp)$/i.test(path);
}
