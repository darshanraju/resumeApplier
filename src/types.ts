export interface JobListing {
  jobId: string;
  platform: "greenhouse" | "lever";
  company: string;
  title: string;
  location: string;
  url: string;
  salary?: string;
}
