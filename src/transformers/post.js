import * as cheerio from "cheerio";

import { BlogPostingEntry } from "../models/BlogPostingEntry.js";
import { DocumentLinkSectionEntry } from "../models/DocumentLinkSectionEntry.js";
import { CategoryEntry } from "../models/CategoryEntry.js";
import { RichTextEntry } from "../models/RichTextEntry.js";
import { EmbedEntry } from "../models/EmbedEntry.js";
import { LinkEntry } from "../models/LinkEntry.js";
import { PersonEntry } from "../models/PersonEntry.js";
import { loadOrCreateAssetForImage } from "../utils/contentful/attachments.js";
import { contentfulPreviewClient, tags } from "../config.js";
import { pad } from "../utils/index.js";
import {
  fieldFilename,
  fieldHasImageFile,
  fieldHasProFilesListPath,
  fieldHasSingleFile,
  fieldProFilesListPath,
} from "../utils/bolt/field.js";
import { fetchOneBoltContentEntry } from "../utils/bolt/fetchOne.js";
import { createImageWithAttribution } from "../utils/contentful/createImageWithAttribution.js";

export const transformBoltPostToBlogPostingEntry = async (post) => {
  const entry = new BlogPostingEntry();

  const fields = post.fields.sort((a, b) => a.order - b.order);

  const coreField = fields[0].data;
  const otherFields = fields.slice(1).map((field) => field.data);
  if (coreField.body) {
    otherFields.unshift({ body: coreField.body });
  }

  pad.log(
    `Creating entry for post: "${coreField.slug?.[0]}" [ID=${post.content_id}]`,
  );

  entry.name = coreField.title?.[0] || post.title;
  entry.identifier = coreField.slug?.[0];
  entry.datePublished = post.published_at;
  // uncomment to automate population; otherwise to be done manually post-migration
  // entry.dateModified = post.modified_at
  entry.startDate = coreField.start_event?.[0];
  entry.endDate = coreField.end_event?.[0];
  entry.site = "dataspace-culturalheritage.eu";
  entry.author = await linkToAuthors(coreField.authors);
  entry.categories = await linkToCategories(post.taxonomy);

  // NOTE: the teaser may have had formatting via html, which is removed here
  if (coreField.teaser?.[0]) {
    entry.description = cheerio.load(coreField.teaser[0]).text();
  }

  if (coreField.intro?.[0]) {
    entry.introduction = coreField.intro[0];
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

  const { associatedMedia, hasPart } = await createOtherFields(
    otherFields,
    entry.name,
  );

  entry.hasPart = hasPart;
  entry.associatedMedia = associatedMedia;

  return entry;
};

const createOtherFields = async (fields, postTitle) => {
  pad.log("- create fields");
  pad.increase();

  let hasPart = [];
  let associatedMedia = [];

  for (const field of fields || []) {
    if (
      field.body ||
      field.selected_resources ||
      fieldHasImageFile(field) ||
      fieldHasProFilesListPath(field)
    ) {
      const sysId = await createHasPart(field, postTitle);
      if (sysId) {
        hasPart = hasPart.concat(sysId);
      }
    } else if (fieldHasSingleFile(field)) {
      const sysId = await createAssociatedMedia(field);
      if (sysId) {
        associatedMedia = associatedMedia.concat(sysId);
      }
    } else {
      pad.log(`[WARN] unknown field w/ keys ${Object.keys(field)}`);
    }
  }

  pad.decrease();

  return {
    hasPart,
    associatedMedia,
  };
};

const categoryEntries = {};
const linkToCategories = async (taxonomy) => {
  const categoryEntryIds = [];

  pad.log("- link to categories");
  pad.increase();

  for (const tagSlug of Object.values(taxonomy || {})
    .flat()
    .filter(Boolean)) {
    pad.log(`- tag "${tagSlug}"`);
    pad.increase();

    const tagCategory = tags.find(
      (tag) => tag.identifier === tagSlug || tag.from?.includes(tag),
    );

    if (tagCategory) {
      pad.log("[KEEP]");

      pad.log(`- looking up category entry for tag "${tagSlug}"`);
      pad.increase();

      if (categoryEntries[tagSlug] === undefined) {
        const categoryEntryResponse = await contentfulPreviewClient.getEntries({
          content_type: "category",
          "fields.identifier": tagSlug,
        });

        if (categoryEntryResponse.total > 0) {
          // memoised to prevent duplicate lookups
          categoryEntries[tagSlug] = categoryEntryResponse.items[0];
          pad.log(`- found`);
        } else {
          // create one
          const categoryEntry = new CategoryEntry();
          categoryEntry.name = tagCategory.name;
          categoryEntry.identifier = tagCategory.identifier;
          await categoryEntry.createAndPublish();
          categoryEntries[tagSlug] = categoryEntry;
        }
      } else {
        pad.log(`- found`);
      }

      pad.decrease();

      categoryEntryIds.push(categoryEntries[tagSlug].sys.id);
    } else {
      pad.log("[DROP]");
    }

    pad.decrease();
  }

  pad.decrease();

  return categoryEntryIds;
};

const personEntries = {};
const linkToAuthors = async (authors) => {
  const authorEntryIds = [];

  for (const authorId of authors || []) {
    const sysId = PersonEntry.sysIdFromMysqlId(authorId);
    pad.log(`- looking up person entry for author [ID=${authorId}]`);

    if (personEntries[authorId] === undefined) {
      try {
        const personEntry = await contentfulPreviewClient.getEntry(sysId);
        personEntries[authorId] = personEntry;
      } catch (e) {
        if (e.message === "The resource could not be found.") {
          personEntries[authorId] = null;
        } else {
          throw e;
        }
      }
    }

    if (personEntries[authorId] === null) {
      pad.log(`  [WARN] not found`);
    } else {
      pad.log(`  found: ${personEntries[authorId].fields.name}`);
      authorEntryIds.push(personEntries[authorId].sys.id);
    }
  }

  return authorEntryIds;
};

const createHasPart = async (field, postTitle) => {
  pad.log("- create post section");
  pad.increase();

  const hasPartSysIds = [];

  const publish =
    !Array.isArray(field.enabled) || field.enabled[0] === "enabled";

  if (fieldHasProFilesListPath(field)) {
    const entry = new DocumentLinkSectionEntry();
    entry.identifier = field.title[0];
    entry.headline = field.title[0];
    entry.link = fieldProFilesListPath(field.fileslistpath[0]);

    await (publish ? entry.createAndPublish() : entry.create());

    hasPartSysIds.push(entry.sys.id);
  } else if (field.body) {
    let entry;
    const body = field.body[0];

    if (/<(iframe|script)[ >]/.test(body)) {
      entry = new EmbedEntry();
      entry.name = `Embed for ${postTitle}`;
      entry.embed = body;
    } else if (body.includes("<lite-youtube ")) {
      const videoid = body.match(/videoid="([^"]+)"/)[1];
      entry = new EmbedEntry();
      entry.name = `YouTube embed for ${postTitle}`;
      entry.embed = `<iframe src="https://www.youtube.com/embed/${videoid}" title="YouTube"></iframe>`;
    } else if (body.includes("<lite-vimeo ")) {
      const videoid = body.match(/videoid="([^"]+)"/)[1];
      entry = new EmbedEntry();
      entry.name = `Vimeo embed for ${postTitle}`;
      entry.embed = `<iframe src="https://player.vimeo.com/video/${videoid}" title="Vimeo"></iframe>`;
    } else {
      entry = new RichTextEntry();
      entry.text = body;
    }

    await (publish ? entry.createAndPublish() : entry.create());

    hasPartSysIds.push(entry.sys.id);
  } else if (field.selected_resources) {
    for (const resourceId of field.selected_resources) {
      const resource = await fetchOneBoltContentEntry(resourceId, "resources");
      const resourceData = resource.fields.find(
        (field) => field.order === null,
      )?.data;

      const entry = new LinkEntry();
      entry.text = resourceData?.buttontext?.[0];
      entry.url = resourceData?.htmllink?.[0];

      if (entry.text && entry.url) {
        await (publish ? entry.createAndPublish() : entry.create());
        hasPartSysIds.push(entry.sys.id);
      } else {
        pad.log(`[WARN] unable to get text and url for resource link`);
      }
    }
  } else if (field.image) {
    const entryId = await createImageWithAttribution(
      field.image,
      {
        creator: field.attribution_creator,
        holder: field.attribution_holder,
        license: field.attribution_license,
        link: field.attribution_link,
        title: field.attribution_title,
      },
      publish,
    );
    if (entryId) {
      hasPartSysIds.push(entryId);
    }
  } else {
    pad.log(`[WARN] ignoring field w/ keys ${Object.keys(field)}`);
  }

  pad.decrease();

  return hasPartSysIds;
};

const createAssociatedMedia = async (field) => {
  pad.log("- create post associated media");
  pad.increase();

  const associatedMediaSysIds = [];

  // TODO: selectively publish asset?
  // const publish =
  //   !Array.isArray(field.enabled) || field.enabled[0] === "enabled";

  if (field.singlefile) {
    const filename = fieldFilename(field.singlefile);
    const asset = await loadOrCreateAssetForImage(
      filename,
      field.singlefile.title,
    );
    associatedMediaSysIds.push(asset?.sys?.id);
  } else {
    pad.log(`[WARN] ignoring field w/ keys ${Object.keys(field)}`);
  }

  pad.decrease();

  return associatedMediaSysIds;
};
