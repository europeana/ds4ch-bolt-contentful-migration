import { mysqlClient, contentfulManagement } from "../config.js";
import { pad } from "../utils/index.js";
import { transformBoltJobToJobPostingEntry } from "../transformers/job.js";
import { fetchOneBoltContentEntry } from "../utils/bolt/fetchOne.js";
import { fetchBoltContentIds } from "../utils/bolt/fetchIds.js";

export const createOne = async (id) => {
  const job = await fetchOneBoltContentEntry(id);
  const entry = await transformBoltJobToJobPostingEntry(job);
  await entry.createAndPublish();

  return entry;
};

export const createAll = async () => {
  const jobIds = await fetchJobIds();
  const count = jobIds.length;

  let i = 0;
  for (const id of jobIds) {
    i = i + 1;
    pad.log(`Job ${i}/${count}`);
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

export const fetchJobIds = () => fetchBoltContentIds("jobs");
