// service-scraper/registry.go
package main

import (
	"fmt"
	"os"
	"sort"
	"strings"
	"sync"
)

var (
	registryLock   sync.RWMutex
	sourceRegistry = make(map[string]SourceConfig)
)

// Company boards checked on 2026-12-25. Override a list without a rebuild by setting
// GREENHOUSE_BOARDS, ASHBY_BOARDS or LEVER_BOARDS to "slug:Name,slug:Name".
var greenhouseBoards = []Board{
	{"stripe", "Stripe"},
	{"airbnb", "Airbnb"},
	{"gitlab", "GitLab"},
	{"cloudflare", "Cloudflare"},
	{"databricks", "Databricks"},
	{"figma", "Figma"},
	{"discord", "Discord"},
	{"coinbase", "Coinbase"},
	{"reddit", "Reddit"},
	{"dropbox", "Dropbox"},
	{"elastic", "Elastic"},
	{"mongodb", "MongoDB"},
	{"datadog", "Datadog"},
	{"twilio", "Twilio"},
	{"instacart", "Instacart"},
	{"robinhood", "Robinhood"},
	{"lyft", "Lyft"},
	{"pinterest", "Pinterest"},
	{"asana", "Asana"},
	{"anthropic", "Anthropic"},
	{"affirm", "Affirm"},
	{"airtable", "Airtable"},
	{"betterment", "Betterment"},
	{"brex", "Brex"},
	{"calendly", "Calendly"},
	{"canonical", "Canonical"},
	{"chime", "Chime"},
	{"contentful", "Contentful"},
	{"deliveroo", "Deliveroo"},
	{"duolingo", "Duolingo"},
	{"epicgames", "Epic Games"},
	{"fastly", "Fastly"},
	{"fivetran", "Fivetran"},
	{"flexport", "Flexport"},
	{"grafanalabs", "Grafana Labs"},
	{"gusto", "Gusto"},
	{"hellofresh", "HelloFresh"},
	{"hubspotjobs", "HubSpot"},
	{"intercom", "Intercom"},
	{"klaviyo", "Klaviyo"},
	{"launchdarkly", "LaunchDarkly"},
	{"mercury", "Mercury"},
	{"monzo", "Monzo"},
	{"mozilla", "Mozilla"},
	{"n26", "N26"},
	{"newrelic", "New Relic"},
	{"okta", "Okta"},
	{"samsara", "Samsara"},
	{"scaleai", "Scale AI"},
	{"sofi", "SoFi"},
	{"squarespace", "Squarespace"},
	{"toast", "Toast"},
	{"tripadvisor", "Tripadvisor"},
	{"vercel", "Vercel"},
	{"waymo", "Waymo"},
	{"wikimedia", "Wikimedia Foundation"},
	{"wise", "Wise"},
	{"zscaler", "Zscaler"},
	{"adyen", "Adyen"},
}

var ashbyBoards = []Board{
	{"openai", "OpenAI"},
	{"notion", "Notion"},
	{"linear", "Linear"},
	{"ramp", "Ramp"},
	{"supabase", "Supabase"},
	{"posthog", "PostHog"},
	{"clickup", "ClickUp"},
	{"cohere", "Cohere"},
	{"decagon", "Decagon"},
	{"elevenlabs", "ElevenLabs"},
	{"harvey", "Harvey"},
	{"lovable", "Lovable"},
	{"multiverse", "Multiverse"},
	{"perplexity", "Perplexity"},
	{"plaid", "Plaid"},
	{"quora", "Quora"},
	{"replit", "Replit"},
	{"sentry", "Sentry"},
	{"sierra", "Sierra"},
	{"wealthsimple", "Wealthsimple"},
	{"zapier", "Zapier"},
}

var leverBoards = []Board{
	{"palantir", "Palantir"},
	{"veeva", "Veeva"},
	{"binance", "Binance"},
	{"15five", "15Five"},
	{"gopuff", "Gopuff"},
	{"jumpcloud", "JumpCloud"},
	{"matchgroup", "Match Group"},
	{"outreach", "Outreach"},
	{"pointclickcare", "PointClickCare"},
	{"ro", "Ro"},
	{"wealthfront", "Wealthfront"},
	{"zoox", "Zoox"},
}

func boardsFromEnv(key string, fallback []Board) []Board {
	raw := strings.TrimSpace(os.Getenv(key))
	if raw == "" {
		return fallback
	}
	var out []Board
	for _, item := range strings.Split(raw, ",") {
		slug, name, _ := strings.Cut(strings.TrimSpace(item), ":")
		slug = strings.TrimSpace(slug)
		if slug == "" {
			continue
		}
		if name = strings.TrimSpace(name); name == "" {
			name = slug
		}
		out = append(out, Board{Slug: slug, Name: name})
	}
	return out
}

// publicFeed describes a free job feed that asks for attribution and a link to its own page.
func publicFeed(id, name, baseURL, attribution, permission string, hosts ...string) SourceConfig {
	return SourceConfig{
		ID: id, Name: name, Version: "1.0.0", Owner: "Seekers Ingestion Team",
		ApprovedHosts: hosts, PermissionRef: permission, ReviewDate: "2026-12-25",
		FieldsCoverage: []string{"title", "company", "location", "description", "url", "source_job_id"},
		Attribution:    attribution,
		FetchBudget:    FetchBudget{MaxRequestsPerSecond: 1.0, MaxBurst: 1, DailyLimit: 200},
		TimeoutSeconds: 60, RetentionDays: 90, ExpiryDays: 21, Enabled: true,
		Type: "json_api", BaseURL: baseURL, IntervalMinutes: 360,
	}
}

func init() {
	// Register sources with explicit operational provenance and verifiable configuration
	defaultSources := []SourceConfig{
		{
			ID:             "greenhouse-feed",
			Name:           "Greenhouse Public ATS Feed",
			Version:        "1.0.0",
			Owner:          "Seekers Ingestion Team",
			ApprovedHosts:  []string{"boards-api.greenhouse.io", "boards.greenhouse.io"},
			PermissionRef:  "Public career board API documented at developers.greenhouse.io; terms reviewed 2026-10-27",
			ReviewDate:     "2026-10-27",
			FieldsCoverage: []string{"title", "company", "location", "description", "url", "source_job_id"},
			Attribution:    "Source: Greenhouse public API via hiring company board",
			FetchBudget: FetchBudget{
				MaxRequestsPerSecond: 2.0,
				MaxBurst:             5,
				DailyLimit:           5000,
			},
			TimeoutSeconds:  60,
			RetentionDays:   90,
			ExpiryDays:      3,
			Enabled:         true,
			Type:            "json_api",
			BaseURL:         "https://boards-api.greenhouse.io/v1/boards",
			Boards:          boardsFromEnv("GREENHOUSE_BOARDS", greenhouseBoards),
			IntervalMinutes: 360,
		},
		{
			ID:             "lever-feed",
			Name:           "Lever Public Careers API",
			Version:        "1.0.0",
			Owner:          "Seekers Ingestion Team",
			ApprovedHosts:  []string{"api.lever.co", "jobs.lever.co"},
			PermissionRef:  "Public postings API documented at hire.lever.co/developer/postings-api; terms reviewed 2026-10-27",
			ReviewDate:     "2026-10-27",
			FieldsCoverage: []string{"title", "company", "location", "description", "url", "source_job_id"},
			Attribution:    "Source: Lever public postings API",
			FetchBudget: FetchBudget{
				MaxRequestsPerSecond: 2.0,
				MaxBurst:             5,
				DailyLimit:           5000,
			},
			TimeoutSeconds:  60,
			RetentionDays:   90,
			ExpiryDays:      3,
			Enabled:         true,
			Type:            "json_api",
			BaseURL:         "https://api.lever.co/v0/postings",
			Boards:          boardsFromEnv("LEVER_BOARDS", leverBoards),
			IntervalMinutes: 360,
		},
		{
			ID:              "ashby-feed",
			Name:            "Ashby Public Job Postings API",
			Version:         "1.0.0",
			Owner:           "Seekers Ingestion Team",
			ApprovedHosts:   []string{"api.ashbyhq.com"},
			PermissionRef:   "Public job posting API documented at developers.ashbyhq.com; reviewed 2026-12-25",
			ReviewDate:      "2026-12-25",
			FieldsCoverage:  []string{"title", "company", "location", "description", "url", "source_job_id"},
			Attribution:     "Source: Ashby public API via hiring company board",
			FetchBudget:     FetchBudget{MaxRequestsPerSecond: 2.0, MaxBurst: 5, DailyLimit: 5000},
			TimeoutSeconds:  60,
			RetentionDays:   90,
			ExpiryDays:      3,
			Enabled:         true,
			Type:            "json_api",
			BaseURL:         "https://api.ashbyhq.com/posting-api/job-board",
			Boards:          boardsFromEnv("ASHBY_BOARDS", ashbyBoards),
			IntervalMinutes: 360,
		},
		publicFeed("himalayas", "Himalayas Remote Jobs", "https://himalayas.app/jobs/api",
			"Source: Himalayas (himalayas.app)", "Public jobs API at himalayas.app/api; link back to listing", "himalayas.app"),
		publicFeed("remoteok", "Remote OK", "https://remoteok.com/api",
			"Source: Remote OK (remoteok.com)", "API terms in feed: follow link back and mention Remote OK as source", "remoteok.com"),
		publicFeed("arbeitnow", "Arbeitnow Job Board", "https://www.arbeitnow.com/api/job-board-api",
			"Source: Arbeitnow (arbeitnow.com)", "Free public job board API at arbeitnow.com/api; link back to listing", "arbeitnow.com"),
		publicFeed("jobicy", "Jobicy Remote Jobs", "https://jobicy.com/api/v2/remote-jobs?count=100",
			"Source: Jobicy (jobicy.com)", "API notice in feed: credit Jobicy and send applicants to the original URL", "jobicy.com"),
		publicFeed("remotive", "Remotive", "https://remotive.com/api/remote-jobs",
			"Source: Remotive (remotive.com)", "API terms in feed: link back, mention Remotive, at most 4 fetches a day, never gate listings behind sign-up", "remotive.com"),
		{
			ID:             "bdjobs-tech",
			Name:           "BDJobs Tech Category Feed",
			Version:        "1.0.0",
			Owner:          "Seekers Ingestion Team",
			ApprovedHosts:  []string{"jobs.bdjobs.com", "bdjobs.com"},
			PermissionRef:  "Syndication licensing pending formal publisher agreement",
			ReviewDate:     "2026-10-27",
			FieldsCoverage: []string{"title", "company", "location", "description", "url", "source_job_id"},
			Attribution:    "Source: BDJobs public listings",
			FetchBudget:    FetchBudget{MaxRequestsPerSecond: 1.0, MaxBurst: 2, DailyLimit: 1000},
			TimeoutSeconds: 15,
			RetentionDays:  90,
			ExpiryDays:     30,
			Enabled:        false,
			DisabledReason: "Live collection disabled: unverified custom API schema; requires dedicated connector implementation and approved syndication agreement",
			Type:           "feed",
			BaseURL:        "https://jobs.bdjobs.com/jobsearch.asp",
		},
		{
			ID:             "chaldal-careers",
			Name:           "Chaldal Engineering Careers",
			Version:        "1.0.0",
			Owner:          "Seekers Ingestion Team",
			ApprovedHosts:  []string{"chaldal.com", "careers.chaldal.com"},
			PermissionRef:  "Employer direct careers API pending API schema specification",
			ReviewDate:     "2026-10-27",
			FieldsCoverage: []string{"title", "company", "location", "description", "url", "source_job_id"},
			Attribution:    "Source: Chaldal Careers",
			FetchBudget:    FetchBudget{MaxRequestsPerSecond: 1.0, MaxBurst: 2, DailyLimit: 500},
			TimeoutSeconds: 15,
			RetentionDays:  90,
			ExpiryDays:     30,
			Enabled:        false,
			DisabledReason: "Live collection disabled: employer endpoint is not an ATS feed; requires verified connector",
			Type:           "json_api",
			BaseURL:        "https://careers.chaldal.com/api/jobs",
		},
		{
			ID:             "pathao-careers",
			Name:           "Pathao Tech Careers",
			Version:        "1.0.0",
			Owner:          "Seekers Ingestion Team",
			ApprovedHosts:  []string{"pathao.com", "careers.pathao.com"},
			PermissionRef:  "Employer direct careers feed pending endpoint confirmation",
			ReviewDate:     "2026-10-27",
			FieldsCoverage: []string{"title", "company", "location", "description", "url", "source_job_id"},
			Attribution:    "Source: Pathao Careers",
			FetchBudget:    FetchBudget{MaxRequestsPerSecond: 1.0, MaxBurst: 2, DailyLimit: 500},
			TimeoutSeconds: 15,
			RetentionDays:  90,
			ExpiryDays:     30,
			Enabled:        false,
			DisabledReason: "Live collection disabled: employer endpoint is not an ATS feed; requires verified connector",
			Type:           "json_api",
			BaseURL:        "https://pathao.com/careers/jobs",
		},
		{
			ID:             "linkedin-bd",
			Name:           "LinkedIn Bangladesh",
			Version:        "1.0.0",
			Owner:          "Seekers Ingestion Team",
			ApprovedHosts:  []string{"www.linkedin.com", "linkedin.com"},
			PermissionRef:  "User Agreement Section 8.2 prohibits automated access without express permission",
			ReviewDate:     "2026-10-27",
			FieldsCoverage: []string{"title", "company", "location", "description", "url"},
			Attribution:    "Source: LinkedIn",
			FetchBudget:    FetchBudget{MaxRequestsPerSecond: 0, MaxBurst: 0, DailyLimit: 0},
			TimeoutSeconds: 15,
			RetentionDays:  90,
			ExpiryDays:     30,
			Enabled:        false,
			DisabledReason: "Live collection disabled: automated scraping requires formal LinkedIn Talent Hub / partner agreement",
			Type:           "html",
		},
		{
			ID:             "fixture-local",
			Name:           "Deterministic Local Test Fixture",
			Version:        "1.0.0",
			Owner:          "Seekers Engineering",
			ApprovedHosts:  []string{"localhost", "127.0.0.1"},
			PermissionRef:  "Local mock fixture data for offline integration testing; no external network traffic",
			ReviewDate:     "2026-10-27",
			FieldsCoverage: []string{"title", "company", "location", "description", "url", "source_job_id"},
			Attribution:    "Synthetic test fixture",
			FetchBudget:    FetchBudget{MaxRequestsPerSecond: 100.0, MaxBurst: 100, DailyLimit: 100000},
			TimeoutSeconds: 5,
			RetentionDays:  1,
			ExpiryDays:     1,
			Enabled:        true,
			Type:           "fixture",
		},
	}

	for _, s := range defaultSources {
		sourceRegistry[s.ID] = s
	}
}

// GetSource returns the registered configuration for a source ID
func GetSource(id string) (SourceConfig, error) {
	registryLock.RLock()
	defer registryLock.RUnlock()

	src, exists := sourceRegistry[id]
	if !exists {
		return SourceConfig{}, fmt.Errorf("source '%s' not found in registry", id)
	}
	return src, nil
}

// ListSources returns all registered source configurations
func ListSources() []SourceConfig {
	registryLock.RLock()
	defer registryLock.RUnlock()

	out := make([]SourceConfig, 0, len(sourceRegistry))
	for _, s := range sourceRegistry {
		out = append(out, s)
	}
	sort.Slice(out, func(i, j int) bool { return out[i].ID < out[j].ID })
	return out
}

// ListEnabledSources returns only active and compliant sources
func ListEnabledSources() []SourceConfig {
	registryLock.RLock()
	defer registryLock.RUnlock()

	out := make([]SourceConfig, 0, len(sourceRegistry))
	for _, s := range sourceRegistry {
		if s.Enabled {
			out = append(out, s)
		}
	}
	return out
}
