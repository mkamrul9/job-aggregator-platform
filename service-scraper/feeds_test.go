package main

import (
	"errors"
	"reflect"
	"strings"
	"testing"
	"time"
)

func TestExtractSkills(t *testing.T) {
	cases := []struct {
		text string
		want []string
	}{
		{"We use Python, Go, and PostgreSQL on k8s.", []string{"Go", "Kubernetes", "PostgreSQL", "Python"}},
		{"React/Node.js developer with CI/CD and C++ experience", []string{"C++", "CI/CD", "Node.js", "React"}},
		{"Ready to Go to market? Our R&D team will excel and react quickly.", []string{"React"}},
		{"History teacher teaching world civilizations.", []string{}},
		{"Advanced Excel, Salesforce and customer service", []string{"Customer Support", "Microsoft Excel", "Salesforce"}},
	}
	for _, c := range cases {
		if got := ExtractSkills(c.text); !reflect.DeepEqual(got, c.want) {
			t.Errorf("ExtractSkills(%q) = %v, want %v", c.text, got, c.want)
		}
	}
}

func TestInference(t *testing.T) {
	for title, want := range map[string]string{
		"Senior Backend Engineer": "SENIOR", "Staff Engineer": "LEAD", "VP, Sales": "EXECUTIVE", "Lead Generation Specialist": "UNSPECIFIED",
		"Software Engineer Intern": "ENTRY", "Junior Analyst": "ENTRY", "Account Manager": "UNSPECIFIED",
	} {
		if got := InferSeniority(title); got != want {
			t.Errorf("InferSeniority(%q) = %s, want %s", title, got, want)
		}
	}
	if got := InferRemote("", "Remote - US", "Engineer"); got != RemoteFull {
		t.Errorf("remote location gave %s", got)
	}
	if got := InferRemote("Hybrid", "Remote", "Engineer"); got != RemoteHybrid {
		t.Errorf("explicit value must win, got %s", got)
	}
	if got := InferRemote("", "Dhaka", "Engineer"); got != RemoteUnspecified {
		t.Errorf("unknown must stay unspecified, got %s", got)
	}
	if NormalizeSalary("EUR", "yearly", 1, 2) != nil || NormalizeSalary("USD", "hourly", 20, 30) != nil {
		t.Error("unsupported salaries must be dropped, not converted")
	}
}

func TestNormalizeURL(t *testing.T) {
	for in, want := range map[string]string{
		"https://Example.com/jobs/1/?utm_source=x&b=2&a=1": "https://example.com/jobs/1?a=1&b=2",
		"https://example.com":                              "https://example.com/",
		"https://stripe.com/jobs/search?gh_jid=1":          "https://stripe.com/jobs/search?gh_jid=1",
	} {
		if got := NormalizeURL(in); got != want {
			t.Errorf("NormalizeURL(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestHTMLToTextKeepsStructure(t *testing.T) {
	got := HTMLToText(`&lt;p&gt;About &lt;b&gt;us&lt;/b&gt;.&lt;/p&gt;&lt;ul&gt;&lt;li&gt;Ship &amp;amp; learn&lt;/li&gt;&lt;li&gt;Test&lt;/li&gt;&lt;/ul&gt;`)
	if want := "About us.\n\n• Ship & learn\n• Test"; got != want {
		t.Errorf("got %q want %q", got, want)
	}
}

func TestFeedParsers(t *testing.T) {
	desc := "<p>Build Python services with Docker.</p>"
	ok, err := ParseRemoteOKPayload([]byte(`[{"legal":"notice"},{"id":"9","epoch":1700000000,"company":"Acme","position":"Senior Engineer","description":"`+desc+`","location":"","salary_min":100000,"salary_max":150000,"url":"https://remoteOK.com/jobs/9"}]`), "remoteok", 0)
	if err != nil || len(ok) != 1 {
		t.Fatalf("remoteok: %v %d", err, len(ok))
	}
	j := ok[0]
	if j.URL != "https://remoteok.com/jobs/9" || j.RemoteEligibility != RemoteFull || j.Salary == nil || j.Salary.Max != 150000 || j.Seniority != "SENIOR" {
		t.Errorf("unexpected job: %+v", j)
	}
	if j.SourceURLHash != HashURL(j.URL) || !reflect.DeepEqual(j.Skills, []string{"Docker", "Python"}) {
		t.Errorf("hash or skills wrong: %+v", j)
	}

	ash, err := ParseAshbyPayload([]byte(`{"jobs":[{"id":"a","title":"Hidden","isListed":false,"jobUrl":"https://jobs.ashbyhq.com/x/a","descriptionHtml":"`+desc+`"},{"id":"b","title":"Designer","isListed":true,"workplaceType":"Hybrid","employmentType":"FullTime","location":"London","jobUrl":"https://jobs.ashbyhq.com/x/b","descriptionHtml":"`+desc+`","compensation":{"summaryComponents":[{"compensationType":"Salary","interval":"1 YEAR","currencyCode":"USD","minValue":90000,"maxValue":120000}]}}]}`), "ashby-feed", "Acme", 0)
	if err != nil || len(ash) != 1 || ash[0].JobType != "FULL_TIME" || ash[0].Salary == nil {
		t.Fatalf("ashby: %v %+v", err, ash)
	}

	past := time.Now().Add(-time.Hour).Format(time.RFC3339)
	job, err := ParseJobicyPayload([]byte(`{"jobs":[{"id":1,"url":"https://jobicy.com/1","jobTitle":"Old role","companyName":"A","jobDescription":"`+desc+`","expiryDate":"`+past+`"}]}`), "jobicy", 0)
	if err != nil || len(job) != 0 {
		t.Errorf("expired listing must be skipped quietly: %v %d", err, len(job))
	}
	if _, err := ParseRemotivePayload([]byte(`{"jobs":[{"id":1}]}`), "remotive", 0); !errors.Is(err, ErrDriftDetected) {
		t.Errorf("schema drift must be reported, got %v", err)
	}
	if _, err := ParseArbeitnowPayload([]byte(`<html>`), "arbeitnow", 0); !errors.Is(err, ErrDriftDetected) {
		t.Errorf("non-JSON must be reported as drift, got %v", err)
	}
}

func TestPayloadLimitsMatchContract(t *testing.T) {
	p, ok := buildPayload("x-source", rawJob{ID: strings.Repeat("9", 300), URL: "https://e.com/1", Title: strings.Repeat("é😀", 200),
		Company: strings.Repeat("c", 400), Description: strings.Repeat("word ", 10000), Published: time.Now().Add(48 * time.Hour)}, time.Now())
	if !ok || len(p.SourceJobID) > 128 || len(p.Company) > 150 || len(p.Description) > maxDescriptionChars || p.Location != "Unspecified" {
		t.Fatalf("limits not enforced: ok=%v", ok)
	}
	if pub, _ := time.Parse(time.RFC3339, p.PublishedAt); pub.After(time.Now()) {
		t.Error("future publication date must be clamped")
	}
}

func TestEverySourceHasAConnector(t *testing.T) {
	for _, s := range ListEnabledSources() {
		if s.Type == "fixture" {
			continue
		}
		if _, err := NewConnector(s); err != nil {
			t.Error(err)
		}
		if strings.HasSuffix(s.ID, "-feed") && len(s.Boards) == 0 {
			t.Errorf("%s has no boards", s.ID)
		}
	}
}

func TestIsDue(t *testing.T) {
	now := time.Now()
	src := SourceConfig{IntervalMinutes: 60}
	if !isDue(src, &Checkpoint{Status: "IDLE"}, now) {
		t.Error("a source that never ran is due")
	}
	if isDue(src, &Checkpoint{Status: "COMPLETED", LastSuccessAt: now.Add(-30 * time.Minute)}, now) {
		t.Error("must wait for the interval")
	}
	if isDue(src, &Checkpoint{Status: "FAILED", LastRunAt: now.Add(-5 * time.Minute)}, now) {
		t.Error("must back off after a failure")
	}
}

func TestHTMLToTextDoubleEscaped(t *testing.T) {
	got := HTMLToText(`<div>&lt;p&gt;About us.&amp;nbsp;&lt;/p&gt;&lt;p&gt;R&amp;amp;D team&lt;/p&gt;</div>`)
	if want := "About us.\n\nR&D team"; got != want && got != "About us.\nR&D team" {
		t.Errorf("got %q, want %q", got, want)
	}
	if got := HTMLToText("<p>Salary &lt; 100 and a &lt;b</p>"); got != "Salary < 100 and a <b" {
		t.Errorf("text that only looks like a tag changed: %q", got)
	}
}
