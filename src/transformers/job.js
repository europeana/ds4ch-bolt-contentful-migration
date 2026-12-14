import * as cheerio from "cheerio";

import { JobPostingEntry } from "../models/JobPostingEntry.js";
import { RichTextEntry } from "../models/RichTextEntry.js";
import { pad } from "../utils/index.js";
import { createImageWithAttribution } from "../utils/contentful/createImageWithAttribution.js";
import { loadOrCreateAssetForImage } from "../utils/contentful/attachments.js";

export const transformBoltJobToJobPostingEntry = async (job) => {
  const entry = new JobPostingEntry();

  const fields = job.fields.sort((a, b) => a.order - b.order);

  const coreField = fields[0].data;

  // console.log("coreField", coreField)
  // process.exit(0)

  pad.log(
    `Creating entry for job: "${coreField.slug?.[0]}" [ID=${job.content_id}]`,
  );

  entry.title = coreField.title?.[0] || job.title;
  entry.identifier = coreField.slug?.[0];
  entry.baseSalary = coreField.salary_eur?.[0];
  entry.datePosted = job.published_at;
  entry.validThrough = coreField.deadline?.[0];

  if (coreField.teaser_image?.filename) {
    const imageAsset = await loadOrCreateAssetForImage(
      coreField.teaser_image.filename,
      coreField.teaser_image.title,
      coreField.teaser_image.alt,
    );
    entry.image = imageAsset?.sys?.id;
  }

  if (coreField.position_type?.[0]) {
    if (/full/i.test(coreField.position_type[0])) {
      entry.employmentType = "Full-time";
    } else if (/part/i.test(coreField.position_type[0])) {
      entry.employmentType = "Part-time";
    } else if (/intern/i.test(coreField.position_type[0])) {
      entry.employmentType = "Internship";
    }
  }

  // NOTE: the teaser may have had formatting via html, which is removed here
  if (coreField.teaser?.[0]) {
    entry.description = cheerio.load(coreField.teaser[0]).text();
  }

  entry.primaryImageOfPage = await createImageWithAttribution(
    coreField.image,
    {
      creator: coreField.image_attribution_creator,
      holder: coreField.image_attribution_holder,
      license: coreField.image_attribution_license,
      link: coreField.image_attribution_link,
      title: coreField.image_attribution_title,
    },
    true,
  );

  if (coreField.body?.[0]) {
    const bodyDoc = cheerio.load(job.fields[0].data.body?.[0] || "");
    const locationNode = bodyDoc("p:contains(Location)");
    const locationMatch = locationNode
      .text()
      .match(/location((:|\s+-)\s+)(.*)/i);
    entry.jobLocation = locationMatch?.[3];
    locationNode.remove();

    const bodyEntry = new RichTextEntry();
    bodyEntry.text = bodyDoc.html();
    await bodyEntry.createAndPublish();
    entry.hasPart = [bodyEntry.sys.id];
  }

  return entry;
};
