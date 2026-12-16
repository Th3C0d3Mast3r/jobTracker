"""The company directory: which careers system each company uses.

To add a company, append a C(...) line. The adapter ("ats") names are in adapters/.
Run  python -m jobscraper detect <careers-url>  to find out which system a site uses.
"""
from __future__ import annotations

from .core import Company


def C(id, name, category, careers_url, ats, note="", **config) -> Company:
    return Company(id=id, name=name, category=category, careers_url=careers_url, ats=ats, config=config, note=note)


def WD(id, name, category, tenant, wd, site, note=""):
    return C(id, name, category, f"https://{tenant}.{wd}.myworkdayjobs.com/en-US/{site}", "workday", note,
             tenant=tenant, wd=wd, site=site)


BIG = "Big Tech"
CHIP = "Semiconductors & Hardware"
ENT = "Enterprise Software & Cloud"
DEV = "Security & Developer Tools"
FIN = "Banking & Finance"
CON = "Consulting & Services"
IND = "Automotive, Aerospace & Industrial"
RET = "Consumer & Retail"
INDIA = "Indian Startups"
MEDIA = "Media & Telecom"

COMPANIES: list[Company] = [
    # ---- FAANG / big tech
    C("meta", "Meta", BIG, "https://www.metacareers.com/jobs?q={query}", "link",
      "Meta loads jobs through a private API; opens the search page (or use agent mode)."),
    C("apple", "Apple", BIG, "https://jobs.apple.com/en-us/search", "apple"),
    C("amazon", "Amazon", BIG, "https://www.amazon.jobs/en/search", "amazon"),
    C("amazon-prime", "Amazon Prime Video", BIG, "https://www.amazon.jobs/en/search?base_query=Prime+Video",
      "amazon", "Amazon jobs search narrowed to 'Prime Video'.", fixed_query="Prime Video"),
    C("netflix", "Netflix", BIG, "https://explore.jobs.netflix.net/careers", "eightfold",
      host="explore.jobs.netflix.net", domain="netflix.com"),
    C("google", "Google", BIG, "https://www.google.com/about/careers/applications/jobs/results", "google"),
    C("microsoft", "Microsoft", BIG, "https://apply.careers.microsoft.com/careers?domain=microsoft.com", "eightfold",
      "Rate-limits frequent searches; if so, wait a few minutes.",
      host="apply.careers.microsoft.com", domain="microsoft.com"),
    C("linkedin", "LinkedIn", BIG, "https://www.linkedin.com/company/linkedin/jobs/", "link",
      "LinkedIn's terms forbid scraping; opens LinkedIn's own jobs page."),
    C("uber", "Uber", BIG, "https://www.uber.com/us/en/careers/list/", "oracle_hcm",
      host="iaziqy.fa.ocs.oraclecloud.com", site="UberCareers"),
    C("spotify", "Spotify", BIG, "https://www.lifeatspotify.com/jobs", "link",
      "Jobs are loaded in the browser; opens the careers page."),
    C("ibm", "IBM", BIG, "https://www.ibm.com/careers/search?q={query}", "link",
      "Jobs are loaded in the browser; opens the search page."),
    C("huawei", "Huawei", BIG, "https://career.huawei.com/reccampportal/portal5/social-recruitment.html", "link",
      "Jobs are loaded in the browser; opens the careers page."),

    # ---- semiconductors & hardware
    WD("nvidia", "NVIDIA", CHIP, "nvidia", "wd5", "NVIDIAExternalCareerSite"),
    WD("intel", "Intel", CHIP, "intel", "wd1", "External"),
    C("qualcomm", "Qualcomm", CHIP, "https://careers.qualcomm.com/careers", "eightfold",
      host="careers.qualcomm.com", domain="qualcomm.com"),
    C("amd", "AMD", CHIP, "https://careers.amd.com/careers-home/jobs", "jibe", host="careers.amd.com"),
    WD("samsung", "Samsung", CHIP, "sec", "wd3", "Samsung_Careers", "Samsung's global Workday site (incl. India R&D)."),
    C("asus", "ASUS", CHIP, "https://www.asus.com/about-asus/careers/", "link", "No public jobs API found."),
    WD("logitech", "Logitech", CHIP, "logitech", "wd5", "Logitech"),
    C("dell", "Dell Technologies", CHIP, "https://jobs.dell.com/", "oracle_hcm",
      host="enterpriseplatform.dell.com", site="CX_1001"),
    WD("hp", "HP", CHIP, "hp", "wd5", "ExternalCareerSite"),

    # ---- enterprise software & cloud
    C("oracle", "Oracle", ENT, "https://careers.oracle.com/en/sites/jobsearch", "oracle_hcm",
      host="eeho.fa.us2.oraclecloud.com", site="CX_45001", public_url="https://careers.oracle.com/en/sites/jobsearch"),
    WD("cisco", "Cisco", ENT, "cisco", "wd5", "Cisco_Careers"),
    WD("salesforce", "Salesforce", ENT, "salesforce", "wd12", "External_Career_Site"),
    WD("vmware", "VMware (Broadcom)", ENT, "broadcom", "wd1", "External_Career",
       "VMware is part of Broadcom; this searches Broadcom's site."),
    WD("adobe", "Adobe", ENT, "adobe", "wd5", "external_experienced"),
    C("atlassian", "Atlassian", ENT, "https://www.atlassian.com/company/careers/all-jobs", "atlassian"),
    C("canonical", "Canonical", ENT, "https://canonical.com/careers", "greenhouse", board="canonical"),
    C("here", "HERE Technologies", ENT, "https://careers.here.com/careers-home/jobs", "jibe", host="careers.here.com"),
    C("notion", "Notion", ENT, "https://www.notion.com/careers", "ashby", board="notion"),
    C("stripe", "Stripe", ENT, "https://stripe.com/jobs/search", "greenhouse", board="stripe"),

    # ---- security & developer tools
    WD("paloalto", "Palo Alto Networks", DEV, "paloaltonetworks", "wd5", "panwexternalcareers"),
    WD("crowdstrike", "CrowdStrike", DEV, "crowdstrike", "wd5", "crowdstrikecareers"),
    C("docker", "Docker", DEV, "https://www.docker.com/careers/", "ashby", board="docker"),
    C("kubernetes", "Kubernetes (CNCF / Linux Foundation)", DEV, "https://www.linuxfoundation.org/about/careers",
      "link", "Kubernetes is an open-source project, not an employer; links to the Linux Foundation (CNCF) careers page."),
    C("jetbrains", "JetBrains", DEV, "https://www.jetbrains.com/careers/jobs/", "greenhouse",
      "Only roles JetBrains posts on its Greenhouse board.", board="jetbrains"),
    WD("postman", "Postman", DEV, "postman", "wd108", "careers"),
    WD("browserstack", "BrowserStack", DEV, "browserstack", "wd3", "External"),

    # ---- banking & finance
    C("jpmc", "JPMorgan Chase", FIN, "https://careers.jpmorgan.com/", "oracle_hcm",
      host="jpmc.fa.oraclecloud.com", site="CX_1001"),
    WD("citi", "Citi", FIN, "citi", "wd5", "2"),
    C("deutsche-bank", "Deutsche Bank", FIN, "https://careers.db.com/professionals/search-roles/", "link",
      "Jobs are loaded in the browser; opens the search page."),
    C("ubs", "UBS", FIN, "https://www.ubs.com/global/en/careers/search-jobs.html", "link",
      "Refuses automated access; opens the search page."),
    WD("barclays", "Barclays", FIN, "barclays", "wd3", "External_Career_Site_Barclays"),
    C("goldman-sachs", "Goldman Sachs", FIN, "https://higher.gs.com/results?search={query}", "link",
      "Jobs are loaded in the browser; opens the search page."),
    WD("bofa", "Bank of America", FIN, "ghr", "wd1", "lateral-us", "Bank of America's experienced-hire (US) site."),
    C("hsbc", "HSBC", FIN, "https://mycareer.hsbc.com/en_GB/external/SearchJobs", "link",
      "Refuses automated access; opens the search page."),
    C("bnp-paribas", "BNP Paribas", FIN, "https://group.bnpparibas/en/careers/all-job-offers", "link",
      "Refuses automated access; opens the search page."),
    WD("mastercard", "Mastercard", FIN, "mastercard", "wd1", "CorporateCareers"),
    WD("visa", "Visa", FIN, "visa", "wd5", "Visa"),
    WD("paypal", "PayPal", FIN, "paypal", "wd1", "jobs"),
    WD("blackrock", "BlackRock", FIN, "blackrock", "wd1", "BlackRock_Professional"),
    C("bny", "BNY", FIN, "https://www.bny.com/corporate/global/en/careers.html", "link",
      "Refuses automated access; opens the careers page."),

    # ---- consulting & services
    C("kpmg", "KPMG (India)", CON, "https://ejgk.fa.em2.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_3",
      "oracle_hcm", host="ejgk.fa.em2.oraclecloud.com", site="CX_3"),
    C("ey", "EY", CON, "https://careers.ey.com/ey/search/", "successfactors", base="https://careers.ey.com", path="/ey/search/"),
    C("deloitte", "Deloitte (US)", CON, "https://apply.deloitte.com/en_US/careers", "avature",
      base="https://apply.deloitte.com/en_US/careers"),
    WD("accenture", "Accenture", CON, "accenture", "wd103", "AccentureCareers"),
    C("capgemini", "Capgemini", CON, "https://www.capgemini.com/careers/join-capgemini/job-search/?search_term={query}",
      "link", "Jobs are loaded in the browser; opens the careers page."),
    C("mckinsey", "McKinsey & Company", CON, "https://www.mckinsey.com/careers/search-jobs?query={query}", "link",
      "Refuses automated access; opens the search page."),
    C("bcg", "BCG", CON, "https://careers.bcg.com/global/en/search-results", "phenom", base="https://careers.bcg.com/global/en"),
    C("lnt", "Larsen & Toubro", CON, "https://www.larsentoubro.com/corporate/careers/", "link",
      "Jobs are loaded in the browser; opens the careers page."),

    # ---- automotive, aerospace & industrial
    C("bosch", "Bosch", IND, "https://jobs.bosch.com/en/", "smartrecruiters", company_id="BoschGroup"),
    C("siemens", "Siemens", IND, "https://jobs.siemens.com/en_US/externaljobs", "avature",
      base="https://jobs.siemens.com/en_US/externaljobs"),
    C("honeywell", "Honeywell", IND, "https://careers.honeywell.com/en/sites/Honeywell/jobs", "oracle_hcm",
      host="ibqbjb.fa.ocs.oraclecloud.com", site="Honeywell", public_url="https://careers.honeywell.com/en/sites/Honeywell"),
    C("schneider", "Schneider Electric", IND, "https://careers.se.com/jobs", "jibe", host="careers.se.com", path=""),
    C("mercedes", "Mercedes-Benz", IND, "https://jobs.mercedes-benz.com/en", "link",
      "Jobs are loaded in the browser; opens the search page."),
    WD("rolls-royce", "Rolls-Royce", IND, "rollsroyce", "wd3", "Professional"),
    C("continental", "Continental", IND, "https://jobs.continental.com/en/", "generic",
      "Rendered with a headless browser (slower; first page of results only).", render=True),
    C("tesla", "Tesla", IND, "https://www.tesla.com/careers/search/?query={query}", "link",
      "Refuses automated access; opens the search page."),
    WD("airbus", "Airbus", IND, "ag", "wd3", "Airbus"),

    # ---- consumer & retail
    C("nestle", "Nestlé", RET, "https://www.nestle.com/jobs/search-jobs?keyword={query}", "link",
      "Refuses automated access; opens the search page."),
    WD("unilever", "Unilever", RET, "unilever", "wd3", "Unilever_Experienced_Professionals"),
    C("walmart", "Walmart", RET, "https://careers.walmart.com/results?q={query}", "link",
      "Jobs are loaded in the browser; opens the careers page."),
    C("kroger", "Kroger Technology", RET, "https://www.kroger.com/i/careers", "link",
      "Refuses automated access; opens the careers page."),
    C("flipkart", "Flipkart", RET, "https://www.flipkartcareers.com/#!/joblist", "link",
      "Jobs are loaded in the browser; opens the job list."),
    C("souled-store", "The Souled Store", RET, "https://www.thesouledstore.com/careers", "link",
      "Jobs are loaded in the browser; opens the careers page."),
    C("nykaa", "Nykaa", RET, "https://careers.nykaa.com/", "link",
      "Jobs are loaded in the browser; opens the careers page."),
    C("zomato", "Zomato (Eternal)", RET, "https://www.eternal.com/careers/", "link",
      "Jobs are loaded in the browser; opens the careers page."),
    C("swiggy", "Swiggy", RET, "https://careers.swiggy.com/", "smartrecruiters", company_id="swiggy"),
    C("delhivery", "Delhivery", RET, "https://www.delhivery.com/careers", "link",
      "Jobs are loaded in the browser; opens the careers page."),

    # ---- Indian startups / fintech
    C("razorpay", "Razorpay", INDIA, "https://razorpay.com/jobs/", "greenhouse", board="razorpaysoftwareprivatelimited"),
    C("phonepe", "PhonePe", INDIA, "https://www.phonepe.com/careers/job-openings/", "link",
      "Jobs are loaded in the browser; opens the careers page."),
    C("paytm", "Paytm", INDIA, "https://jobs.lever.co/paytm", "lever", slug="paytm"),
    C("cred", "CRED", INDIA, "https://careers.cred.club/", "lever", slug="cred"),
    C("zerodha", "Zerodha", INDIA, "https://careers.zerodha.com/", "link",
      "Jobs are loaded in the browser; opens the careers page."),
    C("groww", "Groww", INDIA, "https://groww.in/careers", "greenhouse", board="groww"),

    # ---- media & telecom
    C("jio", "Jio", MEDIA, "https://careers.jio.com/", "link",
      "Jobs are loaded in the browser; opens the careers page."),
    WD("hotstar", "JioHotstar (JioStar)", MEDIA, "jiostar", "wd102", "JioStar"),
]

BY_ID: dict[str, Company] = {c.id: c for c in COMPANIES}
assert len(BY_ID) == len(COMPANIES), "duplicate company id"
