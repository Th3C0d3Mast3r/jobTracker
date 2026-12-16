type GreenhouseJob = {
  title: string;
  absolute_url: string;
  location: { name: string };
};

export async function scrapeDeepMind(params: { keyword?: string }) {
  const url = "https://api.greenhouse.io/v1/boards/deepmind/jobs";

  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      "Accept":     "application/json",
    },
    cache: "no-store",
  });

  if (!res.ok) {
    return { total_jobs: 0, jobs: [], search_url: url, error: `HTTP ${res.status}` };
  }

  const data = await res.json();
  let jobs: GreenhouseJob[] = data.jobs ?? [];

  const kw = params.keyword?.toLowerCase();
  if (kw) jobs = jobs.filter(j => j.title?.toLowerCase().includes(kw));

  return {
    total_jobs: jobs.length,
    jobs: jobs.map(j => ({
      title:    j.title,
      location: j.location?.name ?? "N/A",
      url:      j.absolute_url,
    })),
    search_url: url,
  };
}