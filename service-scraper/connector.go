// service-scraper/connector.go
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strings"
	"time"
)

var (
	ErrDriftDetected = errors.New("source schema drift: required fields missing or response structure changed")
	ErrEmptyResponse = errors.New("empty response returned from source")
	ErrRateLimited   = errors.New("rate limited by source (HTTP 429)")
)

// HTML stripping regexes
var (
	scriptTagRegex = regexp.MustCompile(`(?i)<script[\s\S]*?</script>`)
	styleTagRegex  = regexp.MustCompile(`(?i)<style[\s\S]*?</style>`)
	tagRegex       = regexp.MustCompile(`<[^>]+>`)
	spacesRegex    = regexp.MustCompile(`\s+`)
)

// StripHTML cleans HTML markup into readable plain text
func StripHTML(input string) string {
	cleaned := scriptTagRegex.ReplaceAllString(input, "")
	cleaned = styleTagRegex.ReplaceAllString(cleaned, "")
	cleaned = tagRegex.ReplaceAllString(cleaned, " ")
	cleaned = strings.ReplaceAll(cleaned, "&nbsp;", " ")
	cleaned = strings.ReplaceAll(cleaned, "&amp;", "&")
	cleaned = strings.ReplaceAll(cleaned, "&lt;", "<")
	cleaned = strings.ReplaceAll(cleaned, "&gt;", ">")
	cleaned = spacesRegex.ReplaceAllString(cleaned, " ")
	return strings.TrimSpace(cleaned)
}

// Connector defines interface for fetching and parsing listings from a source
type Connector interface {
	FetchJobs(ctx context.Context, source SourceConfig, limit int) ([]JobCollectedV1Payload, error)
}

// -------------------------------------------------------------
// 1. Greenhouse ATS Connector
// -------------------------------------------------------------
type GreenhouseConnector struct {
	client  *http.Client
	limiter *RateLimiter
}

type greenhouseJob struct {
	ID          int64  `json:"id"`
	Title       string `json:"title"`
	AbsoluteURL string `json:"absolute_url"`
	Location    struct {
		Name string `json:"name"`
	} `json:"location"`
	Content        string `json:"content"`
	Company        string `json:"company_name"`
	FirstPublished string `json:"first_published"`
	Deadline       string `json:"application_deadline"`
}

type greenhouseResponse struct {
	Jobs []greenhouseJob `json:"jobs"`
}

func (c *GreenhouseConnector) FetchJobs(ctx context.Context, source SourceConfig, limit int) ([]JobCollectedV1Payload, error) {
	return fetchBoards(ctx, source, c.limiter, func(b Board) ([]JobCollectedV1Payload, error) {
		// content=true is required: without it the API omits descriptions
		body, err := fetchJSON(ctx, c.client, source.BaseURL+"/"+url.PathEscape(b.Slug)+"/jobs?content=true")
		if err != nil {
			return nil, err
		}
		return ParseGreenhousePayload(body, source.ID, b.Name, limit)
	})
}

// ParseGreenhousePayload parses raw Greenhouse JSON bytes without inventing missing data
func ParseGreenhousePayload(body []byte, sourceID string, defaultCompany string, limit int) ([]JobCollectedV1Payload, error) {
	var ghResp greenhouseResponse
	if err := json.Unmarshal(body, &ghResp); err != nil {
		return nil, fmt.Errorf("%w: %v", ErrDriftDetected, err)
	}

	return collect(sourceID, limit, len(ghResp.Jobs), func(i int) rawJob {
		j := ghResp.Jobs[i]
		company := strings.TrimSpace(j.Company)
		if company == "" {
			company = defaultCompany
		}
		id := ""
		if j.ID > 0 {
			id = fmt.Sprintf("%d", j.ID)
		}
		return rawJob{ID: id, URL: j.AbsoluteURL, Title: j.Title, Company: company, Location: j.Location.Name,
			Description: HTMLToText(j.Content), Published: parseTime(j.FirstPublished), Expires: parseTime(j.Deadline)}
	})
}

// -------------------------------------------------------------
// 2. Lever ATS Connector
// -------------------------------------------------------------
type LeverConnector struct {
	client  *http.Client
	limiter *RateLimiter
}

type leverPosting struct {
	ID         string `json:"id"`
	Text       string `json:"text"`
	HostedURL  string `json:"hostedUrl"`
	Categories struct {
		Location   string `json:"location"`
		Team       string `json:"team"`
		Commitment string `json:"commitment"`
	} `json:"categories"`
	DescriptionPlain string `json:"descriptionPlain"`
	Description      string `json:"description"`
	Lists            []struct {
		Text    string `json:"text"`
		Content string `json:"content"`
	} `json:"lists"`
	AdditionalPlain string `json:"additionalPlain"`
	WorkplaceType   string `json:"workplaceType"`
	CreatedAt       int64  `json:"createdAt"`
	SalaryRange     *struct {
		Currency string  `json:"currency"`
		Interval string  `json:"interval"`
		Min      float64 `json:"min"`
		Max      float64 `json:"max"`
	} `json:"salaryRange"`
}

func (c *LeverConnector) FetchJobs(ctx context.Context, source SourceConfig, limit int) ([]JobCollectedV1Payload, error) {
	return fetchBoards(ctx, source, c.limiter, func(b Board) ([]JobCollectedV1Payload, error) {
		body, err := fetchJSON(ctx, c.client, source.BaseURL+"/"+url.PathEscape(b.Slug)+"?mode=json")
		if err != nil {
			return nil, err
		}
		return ParseLeverPayload(body, source.ID, b.Name, limit)
	})
}

// ParseLeverPayload parses raw Lever JSON bytes without inventing missing data
func ParseLeverPayload(body []byte, sourceID string, defaultCompany string, limit int) ([]JobCollectedV1Payload, error) {
	var postings []leverPosting
	if err := json.Unmarshal(body, &postings); err != nil {
		return nil, fmt.Errorf("%w: %v", ErrDriftDetected, err)
	}

	return collect(sourceID, limit, len(postings), func(i int) rawJob {
		p := postings[i]
		// Lever keeps responsibilities and requirements in separate lists; join the full posting
		parts := []string{tidyText(p.DescriptionPlain)}
		if parts[0] == "" {
			parts[0] = HTMLToText(p.Description)
		}
		for _, l := range p.Lists {
			parts = append(parts, strings.TrimSpace(l.Text+"\n"+HTMLToText(l.Content)))
		}
		if extra := tidyText(p.AdditionalPlain); extra != "" {
			parts = append(parts, extra)
		}
		r := rawJob{ID: p.ID, URL: p.HostedURL, Title: p.Text, Company: defaultCompany, Location: p.Categories.Location,
			Description: strings.TrimSpace(strings.Join(parts, "\n\n")), Remote: p.WorkplaceType, JobType: p.Categories.Commitment}
		if p.CreatedAt > 0 {
			r.Published = unixTime(p.CreatedAt / 1000)
		}
		if p.SalaryRange != nil {
			r.Salary = NormalizeSalary(p.SalaryRange.Currency, p.SalaryRange.Interval, p.SalaryRange.Min, p.SalaryRange.Max)
		}
		return r
	})
}

// -------------------------------------------------------------
// 3. Local Fixture / Offline Connector
// -------------------------------------------------------------
type FixtureConnector struct {
	FixturePath string
}

func (c *FixtureConnector) FetchJobs(ctx context.Context, source SourceConfig, limit int) ([]JobCollectedV1Payload, error) {
	path := c.FixturePath
	if path == "" {
		return nil, errors.New("fixture path not specified")
	}

	data, err := os.ReadFile(path)
	if err != nil {
		return nil, fmt.Errorf("failed to read fixture file '%s': %w", path, err)
	}

	return ParseFixtureData(data, source.ID, limit)
}

// ParseFixtureData parses a local fixture file with explicit format detection and contract validation
func ParseFixtureData(data []byte, defaultSourceID string, limit int) ([]JobCollectedV1Payload, error) {
	trimmed := strings.TrimSpace(string(data))
	if trimmed == "" {
		return nil, fmt.Errorf("%w: fixture file is empty", ErrEmptyResponse)
	}

	// Case 1: Array of objects
	if strings.HasPrefix(trimmed, "[") {
		// Inspect keys of first object to distinguish Lever feed from canonical payload
		var rawArray []map[string]interface{}
		if err := json.Unmarshal(data, &rawArray); err == nil && len(rawArray) > 0 {
			first := rawArray[0]
			_, hasHostedURL := first["hostedUrl"]
			_, hasText := first["text"]
			_, hasCategories := first["categories"]

			if hasHostedURL || hasText || hasCategories {
				// Parse as Lever feed format
				return ParseLeverPayload(data, defaultSourceID, "Tech Corp", limit)
			}

			// Validate as Canonical JobCollectedV1Payload array
			var payloads []JobCollectedV1Payload
			if err := json.Unmarshal(data, &payloads); err == nil {
				results := make([]JobCollectedV1Payload, 0, len(payloads))
				now := time.Now().UTC().Format(time.RFC3339)
				for _, p := range payloads {
					if limit > 0 && len(results) >= limit {
						break
					}
					// Strict validation: reject empty title, company, url, or source_job_id
					if strings.TrimSpace(p.Title) == "" ||
						strings.TrimSpace(p.Company) == "" ||
						strings.TrimSpace(p.URL) == "" ||
						strings.TrimSpace(p.SourceJobID) == "" ||
						len(strings.TrimSpace(p.Description)) < 10 {
						continue
					}

					if p.Source == "" {
						p.Source = defaultSourceID
					}
					if p.SourceURLHash == "" {
						p.SourceURLHash = HashURL(p.URL)
					}
					if p.CollectedAt == "" {
						p.CollectedAt = now
					}
					results = append(results, p)
				}

				if len(results) > 0 {
					return results, nil
				}
				return nil, fmt.Errorf("%w: array contained %d items but none had valid contract fields", ErrDriftDetected, len(payloads))
			}
		}
	}

	// Case 2: Object with "jobs" field (Greenhouse feed format)
	if strings.HasPrefix(trimmed, "{") {
		var rawObj map[string]interface{}
		if err := json.Unmarshal(data, &rawObj); err == nil {
			if _, hasJobs := rawObj["jobs"]; hasJobs {
				return ParseGreenhousePayload(data, defaultSourceID, "Tech Corp", limit)
			}
		}
	}

	return nil, fmt.Errorf("%w: fixture data could not be parsed as valid jobs payload or recognized feed", ErrDriftDetected)
}
