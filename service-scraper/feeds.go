// service-scraper/feeds.go
//
// Connectors for public, documented job APIs. Every listing links back to the page where the
// candidate applies, and none of these connectors scrapes HTML pages.
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"
)

const boardWorkers = 4

const maxResponseBytes = 64 * 1024 * 1024 // large boards with full descriptions reach ~20MB

func userAgent() string {
	if ua := os.Getenv("SCRAPER_USER_AGENT"); ua != "" {
		return ua
	}
	return "SeekersBot/1.0"
}

// fetchJSON performs a bounded GET through the SSRF-hardened client.
func fetchJSON(ctx context.Context, client *http.Client, target string) ([]byte, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, target, nil)
	if err != nil {
		return nil, err
	}
	req.Header.Set("User-Agent", userAgent())
	req.Header.Set("Accept", "application/json")

	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	if resp.StatusCode == http.StatusTooManyRequests {
		return nil, ErrRateLimited
	}
	if resp.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("unexpected status %d from %s", resp.StatusCode, req.URL.Host)
	}
	body, err := io.ReadAll(io.LimitReader(resp.Body, maxResponseBytes+1))
	if err != nil {
		return nil, err
	}
	if len(body) > maxResponseBytes {
		return nil, fmt.Errorf("response from %s exceeds %d bytes", req.URL.Host, maxResponseBytes)
	}
	return body, nil
}

// fetchBoards walks every configured company board. One broken board never blocks the others;
// the source only fails when no board at all could be read.
func fetchBoards(ctx context.Context, src SourceConfig, limiter *RateLimiter,
	fetch func(b Board) ([]JobCollectedV1Payload, error)) ([]JobCollectedV1Payload, error) {
	if len(src.Boards) == 0 {
		return nil, fmt.Errorf("source '%s' has no company boards configured", src.ID)
	}
	var (
		mu      sync.Mutex
		wg      sync.WaitGroup
		all     []JobCollectedV1Payload
		lastErr error
		failed  int
	)
	queue := make(chan Board)
	for w := 0; w < boardWorkers; w++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for b := range queue {
				jobs, err := []JobCollectedV1Payload(nil), ctx.Err()
				if err == nil && limiter != nil {
					err = limiter.WaitWithJitter(ctx) // shared, so parallel workers stay within budget
				}
				if err == nil {
					jobs, err = fetch(b)
				}
				mu.Lock()
				if err != nil {
					failed++
					lastErr = err
					log.Printf("[%s] board '%s' skipped: %v", src.ID, b.Slug, err)
				} else {
					all = append(all, jobs...)
				}
				mu.Unlock()
			}
		}()
	}
	for _, b := range src.Boards {
		queue <- b
	}
	close(queue)
	wg.Wait()

	if err := ctx.Err(); err != nil {
		return nil, err
	}
	if failed == len(src.Boards) {
		return nil, fmt.Errorf("all %d boards failed, last error: %w", failed, lastErr)
	}
	return all, nil
}

func parseTime(v string) time.Time {
	for _, layout := range []string{time.RFC3339, "2006-01-02T15:04:05", "2006-01-02 15:04:05", "2006-01-02"} {
		if t, err := time.Parse(layout, strings.TrimSpace(v)); err == nil {
			return t
		}
	}
	return time.Time{}
}

func unixTime(sec int64) time.Time {
	if sec <= 0 {
		return time.Time{}
	}
	return time.Unix(sec, 0)
}

// collect applies the shared validation and fails loudly if a non-empty feed yields nothing usable.
func collect(sourceID string, limit int, total int, at func(i int) rawJob) ([]JobCollectedV1Payload, error) {
	now := time.Now()
	out := make([]JobCollectedV1Payload, 0, total)
	expired := 0
	for i := 0; i < total; i++ {
		if limit > 0 && len(out) >= limit {
			break
		}
		r := at(i)
		if !r.Expires.IsZero() && r.Expires.Before(now) {
			expired++
			continue
		}
		if p, ok := buildPayload(sourceID, r, now); ok {
			out = append(out, p)
		}
	}
	if total > expired && len(out) == 0 {
		return nil, fmt.Errorf("%w: none of %d records from '%s' had the required fields", ErrDriftDetected, total, sourceID)
	}
	return out, nil
}

// ---- Ashby (company boards) -------------------------------------------------

type AshbyConnector struct {
	client  *http.Client
	limiter *RateLimiter
}

func (c *AshbyConnector) FetchJobs(ctx context.Context, src SourceConfig, limit int) ([]JobCollectedV1Payload, error) {
	return fetchBoards(ctx, src, c.limiter, func(b Board) ([]JobCollectedV1Payload, error) {
		body, err := fetchJSON(ctx, c.client, src.BaseURL+"/"+url.PathEscape(b.Slug)+"?includeCompensation=true")
		if err != nil {
			return nil, err
		}
		return ParseAshbyPayload(body, src.ID, b.Name, limit)
	})
}

func ParseAshbyPayload(body []byte, sourceID string, company string, limit int) ([]JobCollectedV1Payload, error) {
	var resp struct {
		Jobs []struct {
			ID               string `json:"id"`
			Title            string `json:"title"`
			EmploymentType   string `json:"employmentType"`
			Location         string `json:"location"`
			PublishedAt      string `json:"publishedAt"`
			IsListed         *bool  `json:"isListed"`
			WorkplaceType    string `json:"workplaceType"`
			JobURL           string `json:"jobUrl"`
			DescriptionHTML  string `json:"descriptionHtml"`
			DescriptionPlain string `json:"descriptionPlain"`
			Compensation     struct {
				SummaryComponents []struct {
					CompensationType string  `json:"compensationType"`
					Interval         string  `json:"interval"`
					CurrencyCode     string  `json:"currencyCode"`
					MinValue         float64 `json:"minValue"`
					MaxValue         float64 `json:"maxValue"`
				} `json:"summaryComponents"`
			} `json:"compensation"`
		} `json:"jobs"`
	}
	if err := json.Unmarshal(body, &resp); err != nil {
		return nil, fmt.Errorf("%w: %v", ErrDriftDetected, err)
	}
	listed := resp.Jobs[:0]
	for _, j := range resp.Jobs {
		if j.IsListed == nil || *j.IsListed {
			listed = append(listed, j)
		}
	}
	return collect(sourceID, limit, len(listed), func(i int) rawJob {
		j := listed[i]
		desc := HTMLToText(j.DescriptionHTML)
		if desc == "" {
			desc = tidyText(j.DescriptionPlain)
		}
		r := rawJob{ID: j.ID, URL: j.JobURL, Title: j.Title, Company: company, Location: j.Location,
			Description: desc, Remote: j.WorkplaceType, JobType: j.EmploymentType, Published: parseTime(j.PublishedAt)}
		for _, s := range j.Compensation.SummaryComponents {
			if strings.EqualFold(s.CompensationType, "Salary") {
				r.Salary = NormalizeSalary(s.CurrencyCode, s.Interval, s.MinValue, s.MaxValue)
				break
			}
		}
		return r
	})
}

// ---- Himalayas --------------------------------------------------------------

type HimalayasConnector struct {
	client  *http.Client
	limiter *RateLimiter
}

const himalayasMaxPages = 25 // 20 listings a page

func (c *HimalayasConnector) FetchJobs(ctx context.Context, src SourceConfig, limit int) ([]JobCollectedV1Payload, error) {
	var all []JobCollectedV1Payload
	cursor := ""
	for page := 0; page < himalayasMaxPages; page++ {
		if page > 0 && c.limiter != nil {
			if err := c.limiter.WaitWithJitter(ctx); err != nil {
				return all, err
			}
		}
		target := src.BaseURL + "?limit=20"
		if cursor != "" {
			target += "&cursor=" + url.QueryEscape(cursor)
		}
		body, err := fetchJSON(ctx, c.client, target)
		if err != nil {
			if len(all) > 0 {
				log.Printf("[%s] stopped after %d pages: %v", src.ID, page, err)
				return all, nil
			}
			return nil, err
		}
		jobs, next, err := ParseHimalayasPayload(body, src.ID, 0)
		if err != nil {
			if len(all) > 0 {
				log.Printf("[%s] page %d unreadable: %v", src.ID, page, err)
				return all, nil
			}
			return nil, err
		}
		all = append(all, jobs...)
		if limit > 0 && len(all) >= limit {
			return all[:limit], nil
		}
		if next == "" || next == cursor {
			break
		}
		cursor = next
	}
	return all, nil
}

func ParseHimalayasPayload(body []byte, sourceID string, limit int) ([]JobCollectedV1Payload, string, error) {
	var resp struct {
		NextCursor string `json:"nextCursor"`
		Jobs       []struct {
			Title                string   `json:"title"`
			CompanyName          string   `json:"companyName"`
			EmploymentType       string   `json:"employmentType"`
			MinSalary            float64  `json:"minSalary"`
			MaxSalary            float64  `json:"maxSalary"`
			SalaryPeriod         string   `json:"salaryPeriod"`
			Currency             string   `json:"currency"`
			LocationRestrictions []string `json:"locationRestrictions"`
			Description          string   `json:"description"`
			PubDate              int64    `json:"pubDate"`
			ExpiryDate           int64    `json:"expiryDate"`
			GUID                 string   `json:"guid"`
		} `json:"jobs"`
	}
	if err := json.Unmarshal(body, &resp); err != nil {
		return nil, "", fmt.Errorf("%w: %v", ErrDriftDetected, err)
	}
	jobs, err := collect(sourceID, limit, len(resp.Jobs), func(i int) rawJob {
		j := resp.Jobs[i]
		return rawJob{ID: HashURL(j.GUID)[:32], URL: j.GUID, Title: j.Title, Company: j.CompanyName,
			Location: remoteLocation(strings.Join(j.LocationRestrictions, ", ")), Description: HTMLToText(j.Description),
			Remote: "remote", JobType: j.EmploymentType, Published: unixTime(j.PubDate), Expires: unixTime(j.ExpiryDate),
			Salary: NormalizeSalary(j.Currency, j.SalaryPeriod, j.MinSalary, j.MaxSalary)}
	})
	return jobs, resp.NextCursor, err
}

// remoteLocation labels where a remote role can be done from.
func remoteLocation(restriction string) string {
	restriction = oneLine(restriction)
	if restriction == "" {
		return "Remote (Worldwide)"
	}
	if strings.Contains(strings.ToLower(restriction), "remote") {
		return restriction
	}
	return "Remote - " + restriction
}

// ---- Single-document feeds --------------------------------------------------

type parseFunc func(body []byte, sourceID string, limit int) ([]JobCollectedV1Payload, error)

// FeedConnector reads feeds that return every listing in one JSON document.
type FeedConnector struct {
	client *http.Client
	parse  parseFunc
}

func (c *FeedConnector) FetchJobs(ctx context.Context, src SourceConfig, limit int) ([]JobCollectedV1Payload, error) {
	if src.BaseURL == "" {
		return nil, errors.New("feed source missing base_url")
	}
	body, err := fetchJSON(ctx, c.client, src.BaseURL)
	if err != nil {
		return nil, err
	}
	return c.parse(body, src.ID, limit)
}

func ParseRemoteOKPayload(body []byte, sourceID string, limit int) ([]JobCollectedV1Payload, error) {
	type item struct {
		ID          json.RawMessage `json:"id"`
		Epoch       int64           `json:"epoch"`
		Company     string          `json:"company"`
		Position    string          `json:"position"`
		Description string          `json:"description"`
		Location    string          `json:"location"`
		SalaryMin   float64         `json:"salary_min"`
		SalaryMax   float64         `json:"salary_max"`
		URL         string          `json:"url"`
	}
	var items []item
	if err := json.Unmarshal(body, &items); err != nil {
		return nil, fmt.Errorf("%w: %v", ErrDriftDetected, err)
	}
	jobs := items[:0]
	for _, j := range items { // the first element is the API's legal notice, not a listing
		if j.Position != "" {
			jobs = append(jobs, j)
		}
	}
	return collect(sourceID, limit, len(jobs), func(i int) rawJob {
		j := jobs[i]
		return rawJob{ID: strings.Trim(string(j.ID), `"`), URL: j.URL, Title: j.Position, Company: j.Company,
			Location: remoteLocation(j.Location), Description: HTMLToText(j.Description), Remote: "remote",
			Published: unixTime(j.Epoch), Salary: NormalizeSalary("USD", "yearly", j.SalaryMin, j.SalaryMax)}
	})
}

func ParseArbeitnowPayload(body []byte, sourceID string, limit int) ([]JobCollectedV1Payload, error) {
	var resp struct {
		Data []struct {
			Slug        string   `json:"slug"`
			CompanyName string   `json:"company_name"`
			Title       string   `json:"title"`
			Description string   `json:"description"`
			Remote      bool     `json:"remote"`
			URL         string   `json:"url"`
			JobTypes    []string `json:"job_types"`
			Location    string   `json:"location"`
			CreatedAt   int64    `json:"created_at"`
		} `json:"data"`
	}
	if err := json.Unmarshal(body, &resp); err != nil {
		return nil, fmt.Errorf("%w: %v", ErrDriftDetected, err)
	}
	return collect(sourceID, limit, len(resp.Data), func(i int) rawJob {
		j := resp.Data[i]
		remote := ""
		if j.Remote {
			remote = "remote"
		}
		return rawJob{ID: truncate(j.Slug, 128), URL: j.URL, Title: j.Title, Company: j.CompanyName, Location: j.Location,
			Description: HTMLToText(j.Description), Remote: remote, JobType: strings.Join(j.JobTypes, " "), Published: unixTime(j.CreatedAt)}
	})
}

func ParseJobicyPayload(body []byte, sourceID string, limit int) ([]JobCollectedV1Payload, error) {
	var resp struct {
		Jobs []struct {
			ID             int64    `json:"id"`
			URL            string   `json:"url"`
			JobTitle       string   `json:"jobTitle"`
			CompanyName    string   `json:"companyName"`
			JobType        []string `json:"jobType"`
			JobGeo         string   `json:"jobGeo"`
			JobDescription string   `json:"jobDescription"`
			PubDate        string   `json:"pubDate"`
			ExpiryDate     string   `json:"expiryDate"`
			SalaryMin      float64  `json:"salaryMin"`
			SalaryMax      float64  `json:"salaryMax"`
			SalaryCurrency string   `json:"salaryCurrency"`
			SalaryPeriod   string   `json:"salaryPeriod"`
		} `json:"jobs"`
	}
	if err := json.Unmarshal(body, &resp); err != nil {
		return nil, fmt.Errorf("%w: %v", ErrDriftDetected, err)
	}
	return collect(sourceID, limit, len(resp.Jobs), func(i int) rawJob {
		j := resp.Jobs[i]
		return rawJob{ID: strconv.FormatInt(j.ID, 10), URL: j.URL, Title: j.JobTitle, Company: j.CompanyName,
			Location: remoteLocation(j.JobGeo), Description: HTMLToText(j.JobDescription), Remote: "remote",
			JobType: strings.Join(j.JobType, " "), Published: parseTime(j.PubDate), Expires: parseTime(j.ExpiryDate),
			Salary: NormalizeSalary(j.SalaryCurrency, j.SalaryPeriod, j.SalaryMin, j.SalaryMax)}
	})
}

func ParseRemotivePayload(body []byte, sourceID string, limit int) ([]JobCollectedV1Payload, error) {
	var resp struct {
		Jobs []struct {
			ID          int64  `json:"id"`
			URL         string `json:"url"`
			Title       string `json:"title"`
			CompanyName string `json:"company_name"`
			JobType     string `json:"job_type"`
			Published   string `json:"publication_date"`
			Location    string `json:"candidate_required_location"`
			Description string `json:"description"`
		} `json:"jobs"`
	}
	if err := json.Unmarshal(body, &resp); err != nil {
		return nil, fmt.Errorf("%w: %v", ErrDriftDetected, err)
	}
	return collect(sourceID, limit, len(resp.Jobs), func(i int) rawJob {
		j := resp.Jobs[i]
		return rawJob{ID: strconv.FormatInt(j.ID, 10), URL: j.URL, Title: j.Title, Company: j.CompanyName,
			Location: remoteLocation(j.Location), Description: HTMLToText(j.Description), Remote: "remote",
			JobType: j.JobType, Published: parseTime(j.Published)}
	})
}

// NewConnector returns the connector for a registered source.
func NewConnector(src SourceConfig) (Connector, error) {
	client := NewSafeHTTPClient(time.Duration(src.TimeoutSeconds)*time.Second, src.ApprovedHosts)
	limiter := NewRateLimiter(src.FetchBudget.MaxRequestsPerSecond)
	switch src.ID {
	case "greenhouse-feed":
		return &GreenhouseConnector{client: client, limiter: limiter}, nil
	case "lever-feed":
		return &LeverConnector{client: client, limiter: limiter}, nil
	case "ashby-feed":
		return &AshbyConnector{client: client, limiter: limiter}, nil
	case "himalayas":
		return &HimalayasConnector{client: client, limiter: limiter}, nil
	case "remoteok":
		return &FeedConnector{client: client, parse: ParseRemoteOKPayload}, nil
	case "arbeitnow":
		return &FeedConnector{client: client, parse: ParseArbeitnowPayload}, nil
	case "jobicy":
		return &FeedConnector{client: client, parse: ParseJobicyPayload}, nil
	case "remotive":
		return &FeedConnector{client: client, parse: ParseRemotivePayload}, nil
	}
	return nil, fmt.Errorf("no connector implemented for source '%s'", src.ID)
}
