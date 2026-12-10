import { describe, expect, it } from "vitest";
import { isManagedPhotoPath, listingMediaPath } from "./agency-media";

const path =
  "86148d40-a454-4e87-907d-2b6be3a051bc/2fc1ab79-30d5-447d-8f05-ddd8c9c8fe35.webp";
describe("Referencias de fotos", () => {
  it("encuentra la misma foto con distintos prefijos de Storage o parámetros", () => {
    for (const prefix of [
      "/api/storage",
      "https://storage.example.invalid/storage/v1",
    ]) {
      expect(
        listingMediaPath(
          prefix + "/object/public/agency-media/" + path + "?v=2",
        ),
      ).toBe(path);
    }
  });
  it("rechaza el marcador y otros nombres de archivo", () => {
    expect(listingMediaPath("/placeholder.svg")).toBeNull();
    expect(isManagedPhotoPath("not-a-managed-photo%")).toBe(false);
  });
});
