// NVIDIA careers runs on Workday, which exposes a documented POST JSON API.
// No cheerio needed.

type WorkdayJob = {
  title: string;
  locationsText: string;
  externalPath: string;
  postedOn: string;
};

export async function scrapeNvidia(params: {
  query?: string;
  location?: string;
}) {
  const apiUrl = "https://nvidia.wd5.myworkdayjobs.com/wday/cxs/nvidia/NVIDIAExternalCareerSite/jobs";

  const body = {
    appliedFacets: params.location
      ? { "locationCountry": [params.location] }
      : {},
    limit:      20,
    offset:     0,
    searchText: params.query ?? "",
  };

  const res = await fetch(apiUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "User-Agent":   "Mozilla/5.0",
    },
    body: JSON.stringify(body),
  });
  if (!res.ok) return { total_jobs: 0, jobs: [], search_url: apiUrl };

  const data = await res.json();
  const jobs: WorkdayJob[] = data.jobPostings ?? [];

  return {
    total_jobs: data.total ?? jobs.length,
    jobs: jobs.map(j => ({
      title:    j.title,
      location: j.locationsText ?? "N/A",
      posted:   j.postedOn ?? "N/A",
      url: `https://nvidia.wd5.myworkdayjobs.com/en-US/NVIDIAExternalCareerSite${j.externalPath}`,
    })),
    search_url: apiUrl,
  };
}