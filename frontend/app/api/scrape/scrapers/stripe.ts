import * as cheerio from "cheerio";

export async function scrapeStripe(params: {
  teams?: string;
  query?: string;
}) {
  const base = "https://stripe.com/jobs/search?";
  const q = new URLSearchParams();
  if (params.teams) q.append("teams", params.teams);
  if (params.query) q.append("query", params.query);

  const url = base + q.toString();
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
  if (!res.ok) return { total_jobs: 0, jobs: [], search_url: url };

  const $ = cheerio.load(await res.text());
  const rows = $("tbody.TableBody.JobsListings__tableBody tr.TableRow");

  const jobs: { title: string; department: string; location: string; url: string }[] = [];
  rows.each((_, row) => {
    const titleTag = $(row).find("td.JobsListings__tableCell--title a.JobsListings__link");
    const deptTag  = $(row).find("td.JobsListings__tableCell--departments li.JobsListings__departmentsListItem");
    const locTag   = $(row).find("td.JobsListings__tableCell--country span.JobsListings__locationDisplayName");

    jobs.push({
      title:      titleTag.text().trim() || "N/A",
      department: deptTag.text().trim()  || "N/A",
      location:   locTag.text().trim()   || "N/A",
      url:        titleTag.attr("href")  || "N/A",
    });
  });

  return { total_jobs: jobs.length, jobs, search_url: url };
}