// Cloudflare uses Greenhouse internally — hit the JSON API directly.
// No Playwright, no cheerio, no HTML parsing needed.

type GreenhouseJob = {
  id: number;
  title: string;
  absolute_url: string;
  location: { name: string };
  departments: { name: string }[];
};

export async function scrapeCloudflare(params: {
  location?: string;
  department?: string;
  title?: string;
}) {
  const url = "https://api.greenhouse.io/v1/boards/cloudflare/jobs?content=true";
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) return { total_jobs: 0, jobs: [], search_url: url };

  const data = await res.json();
  let jobs: GreenhouseJob[] = data.jobs ?? [];

  // Filter locally — mirrors the Python URL params
  const loc  = params.location?.toLowerCase();
  const dept = params.department?.toLowerCase();
  const ttl  = params.title?.toLowerCase();

  if (loc)  jobs = jobs.filter(j => j.location?.name?.toLowerCase().includes(loc));
  if (dept) jobs = jobs.filter(j => j.departments?.some(d => d.name?.toLowerCase().includes(dept)));
  if (ttl)  jobs = jobs.filter(j => j.title?.toLowerCase().includes(ttl));

  return {
    total_jobs: jobs.length,
    jobs: jobs.map(j => ({
      title:      j.title,
      department: j.departments?.[0]?.name ?? "N/A",
      location:   j.location?.name ?? "N/A",
      url:        j.absolute_url,
    })),
    search_url: url,
  };
}