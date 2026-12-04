import { Entry } from "./Entry.js";

export class DocumentLinkSectionEntry extends Entry {
  static get contentTypeId() {
    return "documentLinkSection";
  }

  get fields() {
    return {
      identifier: this.shortTextField(this.identifier),
      headline: this.shortTextField(this.headline),
      link: this.shortTextField(this.link),
    };
  }
}
