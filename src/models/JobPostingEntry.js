import { Entry } from "./Entry.js";

export class JobPostingEntry extends Entry {
  static get contentTypeId() {
    return "jobPosting";
  }

  constructor(sys = {}) {
    super(sys);
    this.hasPart = [];
  }

  get fields() {
    return {
      description: this.shortTextField(this.description),
      hasPart: this.linkField(this.hasPart),
      identifier: this.shortTextField(this.identifier),
      title: this.textField(this.title, { max: 100 }),
      primaryImageOfPage: this.linkField(this.primaryImageOfPage),
      image: this.image ? this.linkField(this.image, "Asset") : null,
      employmentType: this.shortTextField(this.employmentType),
      baseSalary: this.textField(this.baseSalary, { max: 50 }),
      datePosted: this.dateField(this.datePosted),
      validThrough: this.dateField(this.validThrough),
      jobLocation: this.shortTextField(this.jobLocation),
    };
  }
}
