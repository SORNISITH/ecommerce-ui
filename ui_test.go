package ecommerceui

import (
	"encoding/json"
	"net/http/httptest"
	"regexp"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
)

func get(r *gin.Engine, path string) (int, string) {
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
	return w.Code, w.Body.String()
}

func TestPages(t *testing.T) {
	gin.SetMode(gin.TestMode)
	r := gin.New()
	m := New(Config{Title: `</script><b>Shop`, Lang: "km", Texts: map[string]string{"Cart": "Bag </script>"}})
	if err := m.Mount(r.Group("/app"), Host{Prefix: "/shop", API: "/app/api/shop", Currency: "KHR"}); err != nil {
		t.Fatal(err)
	}
	code, page := get(r, "/app/shop")
	for _, want := range []string{`src="/app/shop/page.js"`, `"api":"/app/api/shop"`, `"currency":"KHR"`, "ស្វែងរក", `lang="km"`} {
		if code != 200 || !strings.Contains(page, want) {
			t.Error(code, "no", want)
		}
	}
	if strings.Count(page, "</script>") != 3 || strings.Contains(page, "<b>Shop") {
		t.Error("a text can leave its place in the page")
	}
	for path, want := range map[string]int{"page.js": 200, "bar.js": 200, "admin.js": 200, "page.css": 200, "page.html": 404, "km.json": 404} {
		if code, _ := get(r, "/app/shop/"+path); code != want {
			t.Error(path, code)
		}
	}
	for _, config := range []Config{{Lang: "xx"}, {Lang: "../ui"}, {Theme: "pink"}, {Scale: 9}} {
		if New(config).Mount(gin.New(), Host{}) == nil {
			t.Errorf("accepted: %+v", config)
		}
	}
	if New(Config{}).Init() == nil {
		t.Error("no Router accepted")
	}
}

func TestEveryTextIsTranslated(t *testing.T) {
	source, _ := webFS.ReadFile("web/km.json")
	texts := map[string]string{}
	if err := json.Unmarshal(source, &texts); err != nil {
		t.Fatal(err)
	}
	for _, name := range []string{"page.js", "admin.js"} {
		code, _ := webFS.ReadFile("web/" + name)
		for _, found := range regexp.MustCompile(`\bt\('([^']+)'`).FindAllStringSubmatch(string(code), -1) {
			if texts[found[1]] == "" {
				t.Errorf("%s: %q is not in km.json", name, found[1])
			}
		}
	}
}

func TestLanguages(t *testing.T) {
	texts := map[string]map[string]string{}
	for _, lang := range []string{"km", "vi", "zh"} {
		source, err := webFS.ReadFile("web/" + lang + ".json")
		if err != nil {
			t.Fatal(err)
		}
		var all map[string]string
		if err := json.Unmarshal(source, &all); err != nil {
			t.Fatal(err)
		}
		texts[lang] = all
	}
	for key := range texts["km"] {
		if texts["vi"][key] == "" || texts["zh"][key] == "" {
			t.Errorf("%q is not in every language", key)
		}
	}
}
