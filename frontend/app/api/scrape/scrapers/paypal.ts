// PayPal careers runs on Eightfold.ai, which exposes a JSON API.

type EightfoldJob = {
  name: string;
  location?: string;
  department?: string;
  job_path: string;
};

export async function scrapePaypal(params: {
  query?: string;
  skills?: string;
  job_category?: string;
  work_location?: string;
}) {
  const q = new URLSearchParams({
    domain:   "paypal.com",
    num_jobs: "100",
    query:    params.query ?? "",
  });
  if (params.skills)        q.append("filter_skills",              params.skills);
  if (params.job_category)  q.append("filter_job_category",       params.job_category);
  if (params.work_location) q.append("filter_work_location_option", params.work_location);

  const url = `https://paypal.eightfold.ai/api/apply/v2/jobs?${q.toString()}`;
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
      title:      j.name,
      location:   j.location   ?? "N/A",
      department: j.department ?? "N/A",
      url:        `https://paypal.eightfold.ai${j.job_path}`,
    })),
    search_url: url,
  };
}