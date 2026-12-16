// Netflix careers (explore.jobs.netflix.net) is JS-rendered, but
// their Eightfold-based backend exposes a JSON API we can hit directly.

type EightfoldJob = {
  name: string;
  location?: string;
  job_path: string;
};

export async function scrapeNetflix(params: {
  teams?: string;
  work_type?: string;
  region?: string;
}) {
  const q = new URLSearchParams({ domain: "netflix.com", num_jobs: "100", query: "" });
  if (params.teams)     q.append("teams",     params.teams);
  if (params.work_type) q.append("work_type", params.work_type);
  if (params.region)    q.append("region",    params.region);

  const url = `https://explore.jobs.netflix.net/api/apply/v2/jobs?${q.toString()}`;
  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0",
      "Accept":     "application/json",
    },
  });
  if (!res.ok) return { total_jobs: 0, jobs: [], search_url: url };

  const data = await res.json();
  const jobs: EightfoldJob[] = data.positions ?? [];

  return {
    total_jobs: data.count ?? jobs.length,
    jobs: jobs.map(j => ({
      title:    j.name,
      location: j.location ?? "N/A",
      url:      `https://explore.jobs.netflix.net${j.job_path}`,
    })),
    search_url: url,
  };
}