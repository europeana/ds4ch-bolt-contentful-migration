export const fieldFilename = (field) => field?.filename || field?.file;
export const fieldHasImageFile = (field) => !!fieldFilename(field?.image);
export const fieldHasSingleFile = (field) => !!fieldFilename(field?.singlefile);
export const fieldProFilesListPath = (field) =>
  field?.startsWith("Europeana_Professional/") &&
  `https://pro.europeana.eu/files/${field}`;
export const fieldHasProFilesListPath = (field) =>
  !!fieldProFilesListPath(field.fileslistpath?.[0]);
