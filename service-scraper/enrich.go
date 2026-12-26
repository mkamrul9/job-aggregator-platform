// service-scraper/enrich.go
package main

import (
	_ "embed"
	"encoding/json"
	"html"
	"net/url"
	"regexp"
	"sort"
	"strings"
	"time"
	"unicode/utf16"
)

// Values shared with contracts/events/job.collected.v1.schema.json
const (
	RemoteFull        = "FULLY_REMOTE"
	RemoteHybrid      = "HYBRID"
	RemoteOnSite      = "ON_SITE"
	RemoteUnspecified = "UNSPECIFIED"

	maxDescriptionChars = 20000
	maxSkillsPerJob     = 25
)

//go:embed skills.json
var skillsJSON []byte

type skillVocabulary struct {
	Skills            map[string][]string `json:"skills"`
	CaseSensitive     map[string]string   `json:"case_sensitive"`
	ContextualAliases map[string]string   `json:"contextual_aliases"`
}

var (
	skillPhrases      = map[string]string{} // lower-cased phrase -> canonical skill
	skillExactPhrases = map[string]string{} // case-sensitive phrase -> canonical skill
	phraseStarts      = map[string]int{}    // first word -> longest phrase starting with it

	// Single-letter / plain-English language names only count inside a technical list,
	// e.g. "Python, Go, Rust" or "experience in R", never "ready to Go" or "R&D".
	contextualRegex = regexp.MustCompile(`(?:[,/(|•]\s*(?:and\s+|or\s+)?|\b(?:in|with|using|like)\s+)(Go|R|C)(?:\s*[,/)|.;]|\s+(?:and|or)\b|\s*$)`)

	internTitleRegex    = regexp.MustCompile(`(?i)\b(intern|internship|trainee|working student|werkstudent)\b`)
	entryTitleRegex     = regexp.MustCompile(`(?i)\b(junior|jr|entry[- ]level|graduate|new grad|apprentice)\b`)
	executiveTitleRegex = regexp.MustCompile(`(?i)\b(director|vp|vice president|chief|cto|ceo|cfo|coo|cmo|head of)\b`)
	leadTitleRegex      = regexp.MustCompile(`(?i)\b(lead|principal|staff|architect)\b`)
	leadGenRegex        = regexp.MustCompile(`(?i)\blead[- ]gen(eration)?\b`)
	seniorTitleRegex    = regexp.MustCompile(`(?i)\b(senior|sr)\b`)
	midTitleRegex       = regexp.MustCompile(`(?i)\b(mid[- ]?level|intermediate)\b`)

	remoteRegex    = regexp.MustCompile(`(?i)\b(remote|work from home|wfh|anywhere|worldwide)\b`)
	hybridRegex    = regexp.MustCompile(`(?i)\bhybrid\b`)
	notRemoteRegex = regexp.MustCompile(`(?i)\b(not remote|no remote|non-remote)\b`)

	blockTagRegex = regexp.MustCompile(`(?i)<\s*(?:/\s*(?:p|div|h[1-6]|ul|ol|tr|section)|br\s*/?)\s*>`)
	listItemRegex = regexp.MustCompile(`(?i)<\s*li[^>]*>`)
	extraNewlines = regexp.MustCompile(`\n{3,}`)
	emptyBullets  = regexp.MustCompile(`(?m)^•\s*\n+`)
)

func init() {
	var v skillVocabulary
	if err := json.Unmarshal(skillsJSON, &v); err != nil {
		panic("invalid embedded skills.json: " + err.Error())
	}
	add := func(phrase, canonical string) {
		skillPhrases[strings.ToLower(phrase)] = canonical
		words := strings.Fields(strings.ToLower(phrase))
		if n := len(words); n > phraseStarts[words[0]] {
			phraseStarts[words[0]] = n
		}
	}
	for name, aliases := range v.Skills {
		add(name, name)
		for _, a := range aliases {
			add(a, name)
		}
	}
	for alias, name := range v.ContextualAliases {
		add(alias, name)
	}
	for exact, name := range v.CaseSensitive {
		skillExactPhrases[exact] = name
	}
}

// ExtractSkills finds canonical skills in free text using whole-word phrase matching.
func isSkillRune(r rune) bool {
	return r >= 'a' && r <= 'z' || r >= 'A' && r <= 'Z' || r >= '0' && r <= '9' || strings.ContainsRune(".+#&/-", r)
}

func ExtractSkills(text string) []string {
	found := map[string]bool{}
	raw := strings.FieldsFunc(text, func(r rune) bool { return !isSkillRune(r) })
	words := make([]string, 0, len(raw))
	for _, w := range raw {
		w = strings.TrimRight(w, ".-/&")
		w = strings.TrimLeft(w, "-/&")
		if w == "" {
			continue
		}
		words = append(words, w)
	}

	match := func(phrase string) bool {
		if s, ok := skillPhrases[strings.ToLower(phrase)]; ok {
			found[s] = true
			return true
		}
		if s, ok := skillExactPhrases[phrase]; ok {
			found[s] = true
			return true
		}
		return false
	}

	for i := 0; i < len(words); i++ {
		longest := 1
		if n := phraseStarts[strings.ToLower(words[i])]; n > longest {
			longest = n
		}
		for n := longest; n >= 1; n-- {
			if i+n > len(words) {
				continue
			}
			if match(strings.Join(words[i:i+n], " ")) {
				i += n - 1
				break
			}
			// "React/Node.js" style lists, tried only when the joined token is not itself a skill
			if n == 1 && strings.Contains(words[i], "/") {
				for _, part := range strings.Split(words[i], "/") {
					match(part)
				}
			}
		}
	}
	ambiguous := false // Go, R and C are ordinary words or initials unless they sit in a list
	for _, w := range words {
		if w == "Go" || w == "R" || w == "C" || strings.Contains(w, "/") {
			ambiguous = true
			break
		}
	}
	if !ambiguous {
		text = ""
	}
	for _, m := range contextualRegex.FindAllStringSubmatch(text, -1) {
		found[m[1]] = true
	}

	out := make([]string, 0, len(found))
	for s := range found {
		out = append(out, s)
	}
	sort.Strings(out)
	if len(out) > maxSkillsPerJob {
		out = out[:maxSkillsPerJob]
	}
	return out
}

// InferSeniority derives an experience level from the job title only; unknown stays UNSPECIFIED.
func InferSeniority(title string) string {
	switch {
	case internTitleRegex.MatchString(title), entryTitleRegex.MatchString(title):
		return "ENTRY"
	case executiveTitleRegex.MatchString(title):
		return "EXECUTIVE"
	case leadTitleRegex.MatchString(leadGenRegex.ReplaceAllString(title, "")):
		return "LEAD"
	case seniorTitleRegex.MatchString(title):
		return "SENIOR"
	case midTitleRegex.MatchString(title):
		return "MID"
	}
	return "UNSPECIFIED"
}

// NormalizeJobType maps the many source spellings to the contract enum.
func NormalizeJobType(raw string, title string) string {
	v := strings.ToLower(strings.NewReplacer("-", "", "_", "", " ", "").Replace(raw))
	switch {
	case strings.Contains(v, "intern"), internTitleRegex.MatchString(title):
		return "INTERNSHIP"
	case strings.Contains(v, "parttime"):
		return "PART_TIME"
	case strings.Contains(v, "contract"), strings.Contains(v, "freelance"), strings.Contains(v, "temporary"):
		return "CONTRACT"
	case strings.Contains(v, "fulltime"), strings.Contains(v, "permanent"), strings.Contains(v, "regular"):
		return "FULL_TIME"
	}
	return "UNSPECIFIED"
}

// InferRemote uses the explicit source value when there is one, then the location and title.
func InferRemote(explicit string, location string, title string) string {
	switch strings.ToLower(strings.NewReplacer("-", "", "_", "", " ", "").Replace(explicit)) {
	case "remote", "fullyremote":
		return RemoteFull
	case "hybrid":
		return RemoteHybrid
	case "onsite":
		return RemoteOnSite
	}
	text := location + " " + title
	switch {
	case notRemoteRegex.MatchString(text):
		return RemoteOnSite
	case hybridRegex.MatchString(text):
		return RemoteHybrid
	case remoteRegex.MatchString(text):
		return RemoteFull
	}
	return RemoteUnspecified
}

// NormalizeSalary keeps only what the canonical contract can represent (USD/BDT, monthly/yearly).
// Anything else is dropped rather than converted with an invented rate.
func NormalizeSalary(currency string, period string, min float64, max float64) *JobSalary {
	currency = strings.ToUpper(strings.TrimSpace(currency))
	if currency != "USD" && currency != "BDT" {
		return nil
	}
	p := strings.ToLower(period)
	switch {
	case strings.Contains(p, "year"), strings.Contains(p, "annual"):
		p = "YEARLY"
	case strings.Contains(p, "month"):
		p = "MONTHLY"
	default:
		return nil
	}
	if min <= 0 && max <= 0 {
		return nil
	}
	if max < min {
		max = min
	}
	if min <= 0 {
		min = max
	}
	return &JobSalary{Currency: currency, Period: p, Min: min, Max: max}
}

// NormalizeURL mirrors normalizeCanonicalUrl() in service-ingestion. The two must agree, because
// ingestion recomputes the URL hash and quarantines any event whose hash differs.
func NormalizeURL(raw string) string {
	raw = strings.TrimSpace(raw)
	u, err := url.Parse(raw)
	if err != nil || u.Host == "" {
		return raw
	}
	q := u.Query()
	for _, p := range []string{"utm_source", "utm_medium", "utm_campaign", "utm_term", "utm_content", "fbclid", "gclid", "msclkid", "_ga"} {
		q.Del(p)
	}
	u.RawQuery = q.Encode()
	u.ForceQuery = false
	u.Scheme = strings.ToLower(u.Scheme)
	u.Host = strings.ToLower(u.Host)
	if u.Path == "" {
		u.Path = "/"
	} else if len(u.Path) > 1 && strings.HasSuffix(u.Path, "/") {
		u.Path = strings.TrimSuffix(u.Path, "/")
		u.RawPath = strings.TrimSuffix(u.RawPath, "/")
	}
	return u.String()
}

var escapedTagRegex = regexp.MustCompile(`(?i)&(?:amp;)*lt;/?(?:p|br|div|ul|ol|li|h[1-6]|strong|b|em|i|span|a)(?:\s|/|&(?:amp;)*gt;)`)

// HTMLToText converts markup to readable text, keeping paragraphs and bullet points.
func HTMLToText(input string) string {
	s := input
	// Some boards return HTML that is itself entity-escaped (&lt;p&gt;), even inside real tags, and
	// sometimes twice (&amp;lt;p&amp;gt;)
	for i := 0; i < 3 && escapedTagRegex.MatchString(s); i++ {
		s = html.UnescapeString(s)
	}
	s = scriptTagRegex.ReplaceAllString(s, "")
	s = styleTagRegex.ReplaceAllString(s, "")
	s = strings.ReplaceAll(s, "\n", " ")
	s = listItemRegex.ReplaceAllString(s, "\n• ")
	s = blockTagRegex.ReplaceAllString(s, "\n")
	s = tagRegex.ReplaceAllString(s, " ")
	s = html.UnescapeString(s)
	if strings.Contains(s, "&nbsp;") || strings.Contains(s, "&amp;") {
		s = html.UnescapeString(s)
	}
	return tidyText(s)
}

// collapseSpaces squeezes runs of spaces, and drops those next to a line break or before
// punctuation. A single pass: regular expressions made up most of the crawl's CPU time here.
func collapseSpaces(s string) string {
	var b strings.Builder
	b.Grow(len(s))
	space := false
	atLineStart := true
	for _, r := range s {
		switch r {
		case ' ', '\t', '\f', '\r', '\u00a0', '\u200b':
			space = true
			continue
		case '\n':
			b.WriteByte('\n')
			space, atLineStart = false, true
			continue
		case ',', '.', ';', ':', '!', '?':
			space = false
		}
		if space && !atLineStart {
			b.WriteByte(' ')
		}
		space, atLineStart = false, false
		b.WriteRune(r)
	}
	return b.String()
}

func tidyText(s string) string {
	s = strings.ToValidUTF8(s, "")
	s = collapseSpaces(s)
	s = emptyBullets.ReplaceAllString(s, "• ")
	s = extraNewlines.ReplaceAllString(s, "\n\n")
	return strings.TrimSpace(s)
}

// truncate limits a string by UTF-16 length, which is how the JavaScript validator counts.
func truncate(s string, max int) string {
	s = strings.TrimSpace(s)
	if len(s) <= max {
		return s
	}
	n := 0
	for i, r := range s {
		n += len(utf16.Encode([]rune{r}))
		if n > max {
			return strings.TrimSpace(s[:i])
		}
	}
	return s
}

func oneLine(s string) string {
	return strings.Join(strings.Fields(html.UnescapeString(s)), " ")
}

// rawJob is the common shape every feed connector fills in.
type rawJob struct {
	ID, URL, Title, Company, Location, Description string
	Remote, JobType                                string
	Published                                      time.Time
	Expires                                        time.Time
	Salary                                         *JobSalary
}

// buildPayload validates and enriches one listing. ok is false when a required field is missing.
func buildPayload(sourceID string, r rawJob, now time.Time) (JobCollectedV1Payload, bool) {
	title := truncate(oneLine(r.Title), 200)
	company := truncate(oneLine(r.Company), 150)
	location := truncate(oneLine(r.Location), 150)
	link := NormalizeURL(r.URL)
	id := truncate(r.ID, 128)
	desc := truncate(r.Description, maxDescriptionChars)

	if len([]rune(title)) < 2 || company == "" || id == "" || len(desc) < 10 {
		return JobCollectedV1Payload{}, false
	}
	if !strings.HasPrefix(link, "https://") && !strings.HasPrefix(link, "http://") {
		return JobCollectedV1Payload{}, false
	}
	if !r.Expires.IsZero() && r.Expires.Before(now) {
		return JobCollectedV1Payload{}, false
	}
	if len([]rune(location)) < 2 {
		location = "Unspecified"
	}

	p := JobCollectedV1Payload{
		Source:            sourceID,
		SourceJobID:       id,
		URL:               link,
		SourceURLHash:     HashURL(link),
		Title:             title,
		Company:           company,
		Location:          location,
		Description:       desc,
		CollectedAt:       now.UTC().Format(time.RFC3339),
		RemoteEligibility: InferRemote(r.Remote, location, title),
		JobType:           NormalizeJobType(r.JobType, title),
		Seniority:         InferSeniority(title),
		Skills:            ExtractSkills(title + "\n" + desc),
		Salary:            r.Salary,
	}
	// A source clock that runs ahead must not pin a listing to the top of "newest first"
	if !r.Published.IsZero() {
		pub := r.Published
		if pub.After(now) {
			pub = now
		}
		p.PublishedAt = pub.UTC().Format(time.RFC3339)
	}
	if !r.Expires.IsZero() {
		p.ExpiresAt = r.Expires.UTC().Format(time.RFC3339)
	}
	return p, true
}
