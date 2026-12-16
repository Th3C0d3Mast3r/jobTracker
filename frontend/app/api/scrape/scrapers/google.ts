type GoogleJob = {
  job_title: string;
  job_locations: { display: string }[];
  apply_url: string;
  job_id: string;
  company_name: string;
  education_levels: string[];
  employment_types: string[];
  experience_level: string;
  description_snippet: string;
};

export async function scrapeGoogle(params: {
  location?: string;
  experience?: string;
  skills?: string;
  degree?: string;
  job_type?: string;
}) {
  const q = new URLSearchParams();

  // Google's internal careers JSON API
  q.append("company", "Google");
  q.append("company", "YouTube");
  q.append("hl", "en_US");
  q.append("jlo", "en_US");
  q.append("num", "20");
  q.append("start", "0");

  if (params.location)   q.append("location", params.location);
  if (params.experience) q.append("target_level", params.experience);
  if (params.skills)     q.append("q", params.skills);
  if (params.degree)     q.append("degree", params.degree);
  if (params.job_type)   q.append("employment_type", params.job_type ?? "FULL_TIME");

  const url = `https://careers.google.com/api/jobs/jobs-v1/search/?${q.toString()}`;

  const res = await fetch(url, {
    headers: {
      "User-Agent":      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      "Accept":          "application/json",
      "Accept-Language": "en-US,en;q=0.9",
      "Referer":         "https://careers.google.com/",
    },
    cache: "no-store",
  });

  if (!res.ok) {
    console.error("[google] API error:", res.status, await res.text());
    return { total_jobs: 0, jobs: [], search_url: url, error: `HTTP ${res.status}` };
  }

  const data = await res.json();
  const jobs: GoogleJob[] = data.jobs ?? [];

  return {
    total_jobs: data.count ?? jobs.length,
    jobs: jobs.map(j => ({
      title:       j.job_title,
      location:    j.job_locations?.map(l => l.display).join(", ") ?? "N/A",
      company:     j.company_name ?? "Google",
      type:        j.employment_types?.join(", ") ?? "N/A",
      experience:  j.experience_level ?? "N/A",
      description: j.description_snippet ?? "",
      url:         j.apply_url ?? `https://careers.google.com/jobs/results/${j.job_id}`,
    })),
    search_url: url,
  };
}
// ```

// ---

// Then update `ScrapingResultsDialog` (or wherever you render jobs) to show the URL — because the old scraper returned `url` but your dialog might not be rendering it. Share that component if jobs show as "no url" even after this fix.

// Also open this directly in your browser to confirm the API works:
// ```
// http://localhost:3000/api/scrape?company=google&job_type=FULL_TIME