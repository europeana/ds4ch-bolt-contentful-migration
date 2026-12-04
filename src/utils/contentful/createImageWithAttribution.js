import { ImageWithAttributionEntry } from "../../models/ImageWithAttributionEntry.js";
import { pad } from "../index.js";
import { fieldFilename } from "../bolt/field.js";
import { loadOrCreateAssetForImage } from "./attachments.js";

export const createImageWithAttribution = async (
  image,
  attribution = {},
  publish = true,
) => {
  const filename = fieldFilename(image);
  if (!filename) {
    pad.log("- no image file");
    return null;
  }

  const imageTitle = attribution.title?.[0] || image.title;

  const asset = await loadOrCreateAssetForImage(
    filename,
    imageTitle,
    image.alt,
  );

  const entry = new ImageWithAttributionEntry();
  entry.image = asset?.sys?.id;
  entry.name = imageTitle;
  entry.license = attribution.license?.[0];
  entry.creator = attribution.creator?.[0];
  entry.provider = attribution.holder?.[0];
  entry.url = attribution.link?.[0];

  try {
    await (publish ? entry.createAndPublish() : entry.create());
  } catch (e) {
    if (e.name === "InvalidEntry") {
      pad.increase();
      pad.log(`  [WARN] ${e.name}`);
      pad.decrease();
    } else {
      throw e;
    }
  }

  return entry.sys.id;
};
