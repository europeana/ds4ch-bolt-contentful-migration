import { mysqlClient, contentfulManagement } from "../config.js";
import { pad } from "../utils/index.js";
import { transformBoltPostToBlogPostingEntry } from "../transformers/post.js";
import { fetchOneBoltContentEntry } from "../utils/bolt/fetchOne.js";
import { fetchBoltContentIds } from "../utils/bolt/fetchIds.js";

export const createOne = async (id) => {
  const post = await fetchOneBoltContentEntry(id);
  const entry = await transformBoltPostToBlogPostingEntry(post);
  await entry.createAndPublish();

  return entry;
};

export const createAll = async () => {
  const postIds = await fetchPostIds();
  const count = postIds.length;

  let i = 0;
  for (const id of postIds) {
    i = i + 1;
    pad.log(`Post ${i}/${count}`);
    pad.increase();
    await createOne(id);
    pad.decrease();
  }
};

export const cli = async (args) => {
  await contentfulManagement.connect();
  await mysqlClient.connect();

  if (args[0]) {
    await createOne(args[0]);
  } else {
    await createAll();
  }

  await mysqlClient.connection.end();
};

export const fetchPostIds = () =>
  fetchBoltContentIds("posts", {
    limit: process.env.MIGRATE_POSTS_LIMIT,
    offset: process.env.MIGRATE_POSTS_OFFSET,
    where: "(subsite is null or subsite='pro') and posttype <> 'Publication'",
  });
